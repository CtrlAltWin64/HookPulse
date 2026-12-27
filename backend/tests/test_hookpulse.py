import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.security import sign_payload
from app.services.transformer import apply_transform, validate_event_payload


def test_hmac_signature_deterministic():
    sig1, ts = sign_payload("whsec_test", b'{"amount":500}', timestamp=1700000000)
    sig2, _ = sign_payload("whsec_test", b'{"amount":500}', timestamp=1700000000)
    assert ts == 1700000000
    assert sig1 == sig2
    assert sig1.startswith("t=1700000000,v1=")


def test_schema_validation_and_transform():
    schema = {
        "type": "object",
        "required": ["order_id", "amount"],
        "properties": {"order_id": {"type": "string"}, "amount": {"type": "number"}},
    }
    assert validate_event_payload({"order_id": "ord_1", "amount": 499}, schema) is None
    assert validate_event_payload({"order_id": "ord_1"}, schema) is not None

    transformed = apply_transform(
        {"order_id": "ord_1", "amount": 499},
        "order.paid",
        {"text": "Order {{payload.order_id}} paid ({{event_type}})", "value": "{{payload.amount}}"},
    )
    assert transformed == {"text": "Order ord_1 paid (order.paid)", "value": 499}


@pytest.mark.asyncio
async def test_register_ingest_idempotency_and_schema_gate():
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            reg = await client.post(
                "/api/auth/register",
                json={"email": "pytest@hookpulse.dev", "name": "PyTest", "password": "secret123"},
            )
            assert reg.status_code == 201
            data = reg.json()
            headers = {"Authorization": f"Bearer {data['access_token']}"}

            eps = await client.get("/api/endpoints", headers=headers)
            assert eps.status_code == 200
            ep_id = eps.json()[0]["id"]

            # Register JSON Schema
            sc = await client.post(
                "/api/schemas",
                headers=headers,
                json={
                    "event_type": "payment.succeeded",
                    "json_schema": {"type": "object", "required": ["amount"], "properties": {"amount": {"type": "number"}}},
                },
            )
            assert sc.status_code == 201

            # Invalid payload rejected at gate
            bad = await client.post(
                "/api/events",
                headers=headers,
                json={"endpoint_id": ep_id, "event_type": "payment.succeeded", "payload": {"currency": "INR"}},
            )
            assert bad.status_code == 422

            # Valid payload with idempotency key
            good1 = await client.post(
                "/api/events",
                headers=headers,
                json={
                    "endpoint_id": ep_id,
                    "event_type": "payment.succeeded",
                    "priority": "high",
                    "idempotency_key": "idem-key-1",
                    "payload": {"amount": 999},
                },
            )
            assert good1.status_code == 202
            assert good1.json()["idempotent"] is False

            # Duplicate idempotency key deduplicated
            good2 = await client.post(
                "/api/events",
                headers=headers,
                json={
                    "endpoint_id": ep_id,
                    "event_type": "payment.succeeded",
                    "priority": "high",
                    "idempotency_key": "idem-key-1",
                    "payload": {"amount": 999},
                },
            )
            assert good2.status_code == 202
            assert good2.json()["idempotent"] is True
            assert good2.json()["event_id"] == good1.json()["event_id"]
