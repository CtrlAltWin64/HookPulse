import asyncio
import json
import time
from collections import defaultdict, deque
from typing import Any, AsyncIterator

import redis.asyncio as aioredis

from app.config import settings


class StateStore:
    """Unified state store for idempotency, egress rate limiting, circuit breakers, and live pub/sub.

    Uses Redis in Docker/production mode and falls back to an in-memory asyncio
    implementation when USE_IN_MEMORY_INFRA=true for zero-setup local development.
    """

    def __init__(self) -> None:
        self._redis: aioredis.Redis | None = None
        self._idempotency: dict[str, str] = {}
        self._rate_windows: dict[str, deque[float]] = defaultdict(deque)
        self._circuits: dict[str, dict[str, Any]] = {}
        self._subscribers: dict[str, list[asyncio.Queue[str]]] = defaultdict(list)

    async def connect(self) -> None:
        if not settings.USE_IN_MEMORY_INFRA:
            self._redis = aioredis.from_url(settings.REDIS_URL, decode_responses=True)

    async def close(self) -> None:
        if self._redis is not None:
            await self._redis.aclose()

    # --- Idempotency Shield ---
    async def get_idempotent_event(self, tenant_id: str, key: str) -> str | None:
        full_key = f"idem:{tenant_id}:{key}"
        if self._redis:
            return await self._redis.get(full_key)
        return self._idempotency.get(full_key)

    async def set_idempotent_event(self, tenant_id: str, key: str, event_id: str, ttl_sec: int = 86400) -> None:
        full_key = f"idem:{tenant_id}:{key}"
        if self._redis:
            await self._redis.set(full_key, event_id, ex=ttl_sec)
        else:
            self._idempotency[full_key] = event_id

    # --- Egress Sliding-Window Rate Limiter ---
    async def allow_egress(self, endpoint_id: str, limit_per_sec: int) -> bool:
        now = time.time()
        if self._redis:
            key = f"ratelimit:{endpoint_id}"
            pipe = self._redis.pipeline()
            pipe.zremrangebyscore(key, 0, now - 1.0)
            pipe.zcard(key)
            pipe.zadd(key, {f"{now}-{id(pipe)}": now})
            pipe.expire(key, 2)
            _, count, _, _ = await pipe.execute()
            return int(count) < limit_per_sec

        window = self._rate_windows[endpoint_id]
        while window and window[0] < now - 1.0:
            window.popleft()
        if len(window) >= limit_per_sec:
            return False
        window.append(now)
        return True

    # --- Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN) ---
    async def get_circuit_state(self, endpoint_id: str) -> str:
        now = time.time()
        if self._redis:
            raw = await self._redis.hgetall(f"cb:{endpoint_id}")
            if not raw:
                return "CLOSED"
            state = raw.get("state", "CLOSED")
            opened_at = float(raw.get("opened_at", 0))
            if state == "OPEN" and (now - opened_at) >= settings.CIRCUIT_BREAKER_RECOVERY_SECONDS:
                await self._redis.hset(f"cb:{endpoint_id}", "state", "HALF_OPEN")
                return "HALF_OPEN"
            return state

        cb = self._circuits.get(endpoint_id)
        if not cb:
            return "CLOSED"
        if cb["state"] == "OPEN" and (now - cb["opened_at"]) >= settings.CIRCUIT_BREAKER_RECOVERY_SECONDS:
            cb["state"] = "HALF_OPEN"
        return cb["state"]

    async def record_circuit_success(self, endpoint_id: str) -> str:
        if self._redis:
            await self._redis.delete(f"cb:{endpoint_id}")
            return "CLOSED"
        self._circuits.pop(endpoint_id, None)
        return "CLOSED"

    async def record_circuit_failure(self, endpoint_id: str) -> tuple[str, bool]:
        """Record a delivery failure and return (new_state, tripped_now)."""
        now = time.time()
        if self._redis:
            key = f"cb:{endpoint_id}"
            failures = await self._redis.hincrby(key, "failures", 1)
            if failures >= settings.CIRCUIT_BREAKER_FAILURE_THRESHOLD:
                prev = await self._redis.hget(key, "state")
                await self._redis.hset(key, mapping={"state": "OPEN", "opened_at": str(now), "failures": str(failures)})
                return "OPEN", prev != "OPEN"
            await self._redis.hset(key, "state", "CLOSED")
            return "CLOSED", False

        cb = self._circuits.setdefault(endpoint_id, {"state": "CLOSED", "failures": 0, "opened_at": 0.0})
        cb["failures"] += 1
        if cb["failures"] >= settings.CIRCUIT_BREAKER_FAILURE_THRESHOLD:
            tripped = cb["state"] != "OPEN"
            cb["state"] = "OPEN"
            cb["opened_at"] = now
            return "OPEN", tripped
        return "CLOSED", False

    # --- Live Pub/Sub for WebSocket Streaming ---
    async def publish_live(self, tenant_id: str, message: dict[str, Any]) -> None:
        payload = json.dumps(message, default=str)
        if self._redis:
            await self._redis.publish(f"ws:{tenant_id}", payload)
            return
        for queue in list(self._subscribers.get(tenant_id, [])):
            await queue.put(payload)

    async def subscribe_live(self, tenant_id: str) -> AsyncIterator[str]:
        if self._redis:
            pubsub = self._redis.pubsub()
            await pubsub.subscribe(f"ws:{tenant_id}")
            try:
                async for msg in pubsub.listen():
                    if msg.get("type") == "message":
                        yield str(msg["data"])
            finally:
                await pubsub.unsubscribe(f"ws:{tenant_id}")
                await pubsub.aclose()
            return

        queue: asyncio.Queue[str] = asyncio.Queue()
        self._subscribers[tenant_id].append(queue)
        try:
            while True:
                yield await queue.get()
        finally:
            if queue in self._subscribers[tenant_id]:
                self._subscribers[tenant_id].remove(queue)


state_store = StateStore()
