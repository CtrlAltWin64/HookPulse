import asyncio
import json
import random
import time
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database import AsyncSessionLocal
from app.infra.event_bus import event_bus
from app.infra.state_store import state_store
from app.models import DeliveryAttempt, Endpoint, WebhookEvent
from app.services.metrics import CIRCUIT_TRIPS, DELIVERY_ATTEMPTS, DELIVERY_LATENCY, DLQ_EVENTS
from app.services.security import sign_payload


def compute_backoff_seconds(attempt: int) -> float:
    """Exponential backoff with jitter: 2^attempt seconds (capped at 30s in dev) + jitter."""
    base = min(30.0, float(2 ** max(0, attempt - 1)))
    return round(base + random.uniform(0.1, 0.9), 2)


async def process_event(event_id: str) -> None:
    """Deliver a single webhook event with rate limiting, circuit breaking, and retries."""
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(WebhookEvent)
            .options(selectinload(WebhookEvent.endpoint))
            .where(WebhookEvent.id == event_id)
        )
        event = res.scalar_one_or_none()
        if not event or not event.endpoint or not event.endpoint.is_active:
            return

        endpoint: Endpoint = event.endpoint

        # 1. Check Circuit Breaker
        cb_state = await state_store.get_circuit_state(endpoint.id)
        if cb_state == "OPEN":
            event.status = "retrying"
            event.last_error = "Circuit breaker OPEN — delivery paused while endpoint recovers"
            event.next_retry_at = datetime.now(timezone.utc) + timedelta(seconds=5)
            await db.commit()
            await state_store.publish_live(
                event.tenant_id,
                {"type": "event_update", "event_id": event.id, "status": "retrying", "circuit_state": "OPEN"},
            )
            await event_bus.publish(event.id, priority=event.priority, delay_sec=5.0)
            return

        # 2. Check Egress Rate Limiter (Noisy-Neighbor / Customer Server Protection)
        allowed = await state_store.allow_egress(endpoint.id, endpoint.rate_limit_per_sec)
        if not allowed:
            await event_bus.publish(event.id, priority=event.priority, delay_sec=0.5)
            return

        # 3. Prepare Signed HTTP Request
        body_dict = event.transformed_payload if event.transformed_payload is not None else event.payload
        body_bytes = json.dumps(body_dict, separators=(",", ":"), sort_keys=True).encode("utf-8")
        sig_header, _ = sign_payload(endpoint.secret, body_bytes)

        headers = {
            "Content-Type": "application/json",
            "User-Agent": "HookPulse-Delivery/1.0",
            "X-HookPulse-Event": event.event_type,
            "X-HookPulse-Event-Id": event.id,
            "X-HookPulse-Signature": sig_header,
            **(endpoint.custom_headers or {}),
        }

        event.attempt_count += 1
        event.status = "delivering"
        await db.commit()

        start = time.perf_counter()
        status_code: int | None = None
        response_body: str | None = None
        error_message: str | None = None
        success = False

        try:
            async with httpx.AsyncClient(timeout=endpoint.timeout_ms / 1000.0) as client:
                resp = await client.post(endpoint.url, content=body_bytes, headers=headers)
                status_code = resp.status_code
                response_body = resp.text[:500]
                success = 200 <= resp.status_code < 300
                if not success:
                    error_message = f"HTTP {resp.status_code}: {resp.text[:160]}"
        except Exception as exc:
            error_message = str(exc)[:300]

        elapsed_sec = time.perf_counter() - start
        latency_ms = int(elapsed_sec * 1000)
        DELIVERY_LATENCY.observe(elapsed_sec)

        attempt = DeliveryAttempt(
            event_id=event.id,
            endpoint_id=endpoint.id,
            attempt_number=event.attempt_count,
            status_code=status_code,
            response_body=response_body,
            latency_ms=latency_ms,
            error_message=error_message,
        )
        db.add(attempt)

        if success:
            DELIVERY_ATTEMPTS.labels(outcome="success").inc()
            new_cb = await state_store.record_circuit_success(endpoint.id)
            event.status = "delivered"
            event.delivered_at = datetime.now(timezone.utc)
            event.last_error = None
            event.next_retry_at = None
            await db.commit()
            await state_store.publish_live(
                event.tenant_id,
                {
                    "type": "event_update",
                    "event_id": event.id,
                    "endpoint_id": endpoint.id,
                    "status": "delivered",
                    "latency_ms": latency_ms,
                    "circuit_state": new_cb,
                },
            )
            return

        # Failure path: update circuit breaker and decide retry vs DLQ
        DELIVERY_ATTEMPTS.labels(outcome="failure").inc()
        new_cb, tripped = await state_store.record_circuit_failure(endpoint.id)
        if tripped:
            CIRCUIT_TRIPS.inc()

        event.last_error = error_message or "Delivery failed"
        if event.attempt_count >= endpoint.max_retries:
            event.status = "dlq"
            event.next_retry_at = None
            DLQ_EVENTS.inc()
            await db.commit()
            await state_store.publish_live(
                event.tenant_id,
                {
                    "type": "event_update",
                    "event_id": event.id,
                    "endpoint_id": endpoint.id,
                    "status": "dlq",
                    "latency_ms": latency_ms,
                    "circuit_state": new_cb,
                    "error": event.last_error,
                },
            )
            return

        delay = compute_backoff_seconds(event.attempt_count)
        event.status = "retrying"
        event.next_retry_at = datetime.now(timezone.utc) + timedelta(seconds=delay)
        await db.commit()
        await state_store.publish_live(
            event.tenant_id,
            {
                "type": "event_update",
                "event_id": event.id,
                "endpoint_id": endpoint.id,
                "status": "retrying",
                "latency_ms": latency_ms,
                "circuit_state": new_cb,
                "next_retry_sec": delay,
                "error": event.last_error,
            },
        )
        await event_bus.publish(event.id, priority=event.priority, delay_sec=delay)


async def run_worker_loop() -> None:
    """Continuously consume queued webhook events and deliver them concurrently."""
    async for msg in event_bus.consume():
        asyncio.create_task(process_event(msg["event_id"]))
