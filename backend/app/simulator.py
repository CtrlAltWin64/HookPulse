import asyncio
import random
from collections import deque
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Request, Response

from app.schemas import SimulatorConfig

router = APIRouter(prefix="/api/simulator", tags=["Chaos Simulator"])

_sim_state: dict[str, Any] = {
    "mode": "healthy",
    "delay_ms": 2500,
    "failure_rate": 0.5,
}
_received_logs: deque[dict[str, Any]] = deque(maxlen=50)


@router.get("/config")
async def get_simulator_config() -> dict[str, Any]:
    return {**_sim_state, "recent_deliveries": list(_received_logs)}


@router.post("/config")
async def set_simulator_config(cfg: SimulatorConfig) -> dict[str, Any]:
    _sim_state["mode"] = cfg.mode
    _sim_state["delay_ms"] = cfg.delay_ms
    _sim_state["failure_rate"] = cfg.failure_rate
    return {**_sim_state}


@router.post("/receive")
async def receive_simulated_webhook(request: Request) -> Response:
    """Built-in receiver endpoint that behaves according to the active chaos mode."""
    body = await request.body()
    mode = _sim_state["mode"]

    if mode == "slow":
        await asyncio.sleep(_sim_state["delay_ms"] / 1000.0)

    is_failure = (mode == "dead") or (mode == "flaky" and random.random() < _sim_state["failure_rate"])

    _received_logs.appendleft(
        {
            "received_at": datetime.now(timezone.utc).isoformat(),
            "event": request.headers.get("X-HookPulse-Event", "unknown"),
            "event_id": request.headers.get("X-HookPulse-Event-Id", ""),
            "signature": request.headers.get("X-HookPulse-Signature", ""),
            "mode": mode,
            "outcome": "500 Simulated Failure" if is_failure else "200 OK",
            "payload_preview": body.decode("utf-8", errors="ignore")[:240],
        }
    )

    if is_failure:
        return Response(content='{"error":"Simulated receiver outage"}', status_code=500, media_type="application/json")
    return Response(content='{"ok":true,"message":"Webhook accepted"}', status_code=200, media_type="application/json")
