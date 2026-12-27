import asyncio
import secrets
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Response, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from jose import JWTError, jwt
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import (
    create_access_token,
    generate_api_key,
    get_current_tenant,
    hash_password,
    verify_password,
)
from app.config import settings
from app.database import get_db, init_db
from app.infra.event_bus import event_bus
from app.infra.state_store import state_store
from app.models import Endpoint, EventSchema, Tenant, WebhookEvent
from app.schemas import (
    AuthResponse,
    BulkReplayRequest,
    EndpointCreate,
    EndpointOut,
    EndpointUpdate,
    EventIngest,
    EventOut,
    SchemaCreate,
    SchemaOut,
    TenantLogin,
    TenantRegister,
)
from app.services.metrics import EVENTS_INGESTED
from app.services.security import verification_snippets
from app.services.transformer import apply_transform, validate_event_payload
from app.services.worker import run_worker_loop
from app.simulator import router as simulator_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    await state_store.connect()
    await event_bus.start_producer()
    worker_task = None
    if settings.USE_IN_MEMORY_INFRA:
        worker_task = asyncio.create_task(run_worker_loop())
    try:
        yield
    finally:
        if worker_task:
            worker_task.cancel()
        await event_bus.stop_producer()
        await state_store.close()


app = FastAPI(title="HookPulse API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(simulator_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "mode": "in-memory" if settings.USE_IN_MEMORY_INFRA else "distributed"}


@app.get("/metrics")
async def prometheus_metrics() -> Response:
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


# --- Auth & Workspace ---
@app.post("/api/auth/register", response_model=AuthResponse, status_code=201)
async def register(body: TenantRegister, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(Tenant).where(Tenant.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    raw_key, key_hash, key_prefix = generate_api_key()
    tenant = Tenant(
        email=body.email,
        name=body.name,
        password_hash=hash_password(body.password),
        api_key_hash=key_hash,
        api_key_prefix=key_prefix,
    )
    db.add(tenant)
    await db.commit()
    await db.refresh(tenant)

    # Provision a default Chaos Simulator endpoint so new users can test in 1 click
    sim_endpoint = Endpoint(
        tenant_id=tenant.id,
        name="Chaos Simulator Receiver",
        url="http://localhost:8000/api/simulator/receive",
        secret=f"whsec_{secrets.token_hex(16)}",
        description="Built-in interactive receiver for testing retries, circuit breakers, and DLQ",
        rate_limit_per_sec=25,
        max_retries=4,
    )
    db.add(sim_endpoint)
    await db.commit()

    return AuthResponse(
        access_token=create_access_token(tenant.id),
        tenant_id=tenant.id,
        name=tenant.name,
        email=tenant.email,
        api_key=raw_key,
    )


@app.post("/api/auth/login", response_model=AuthResponse)
async def login(body: TenantLogin, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Tenant).where(Tenant.email == body.email))
    tenant = res.scalar_one_or_none()
    if not tenant or not verify_password(body.password, tenant.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    return AuthResponse(
        access_token=create_access_token(tenant.id),
        tenant_id=tenant.id,
        name=tenant.name,
        email=tenant.email,
    )


@app.post("/api/auth/rotate-key")
async def rotate_api_key(tenant: Tenant = Depends(get_current_tenant), db: AsyncSession = Depends(get_db)):
    raw_key, key_hash, key_prefix = generate_api_key()
    tenant.api_key_hash = key_hash
    tenant.api_key_prefix = key_prefix
    await db.commit()
    return {"api_key": raw_key, "prefix": key_prefix}


@app.get("/api/me")
async def get_me(tenant: Tenant = Depends(get_current_tenant)):
    return {
        "id": tenant.id,
        "name": tenant.name,
        "email": tenant.email,
        "api_key_prefix": tenant.api_key_prefix,
    }


# --- Endpoints ---
@app.get("/api/endpoints", response_model=list[EndpointOut])
async def list_endpoints(tenant: Tenant = Depends(get_current_tenant), db: AsyncSession = Depends(get_db)):
    res = await db.execute(
        select(Endpoint).where(Endpoint.tenant_id == tenant.id).order_by(Endpoint.created_at.desc())
    )
    endpoints = res.scalars().all()
    out: list[EndpointOut] = []
    for ep in endpoints:
        cb = await state_store.get_circuit_state(ep.id)
        out.append(
            EndpointOut(
                id=ep.id,
                name=ep.name,
                url=ep.url,
                secret=ep.secret,
                description=ep.description,
                is_active=ep.is_active,
                rate_limit_per_sec=ep.rate_limit_per_sec,
                max_retries=ep.max_retries,
                timeout_ms=ep.timeout_ms,
                custom_headers=ep.custom_headers or {},
                transform_template=ep.transform_template,
                circuit_state=cb,
                created_at=ep.created_at,
            )
        )
    return out


@app.post("/api/endpoints", response_model=EndpointOut, status_code=201)
async def create_endpoint(
    body: EndpointCreate,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    ep = Endpoint(
        tenant_id=tenant.id,
        name=body.name,
        url=body.url,
        secret=f"whsec_{secrets.token_hex(16)}",
        description=body.description,
        rate_limit_per_sec=body.rate_limit_per_sec,
        max_retries=body.max_retries,
        timeout_ms=body.timeout_ms,
        custom_headers=body.custom_headers,
        transform_template=body.transform_template,
    )
    db.add(ep)
    await db.commit()
    await db.refresh(ep)
    return EndpointOut(
        id=ep.id,
        name=ep.name,
        url=ep.url,
        secret=ep.secret,
        description=ep.description,
        is_active=ep.is_active,
        rate_limit_per_sec=ep.rate_limit_per_sec,
        max_retries=ep.max_retries,
        timeout_ms=ep.timeout_ms,
        custom_headers=ep.custom_headers or {},
        transform_template=ep.transform_template,
        circuit_state="CLOSED",
        created_at=ep.created_at,
    )


@app.patch("/api/endpoints/{endpoint_id}", response_model=EndpointOut)
async def update_endpoint(
    endpoint_id: str,
    body: EndpointUpdate,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Endpoint).where(Endpoint.id == endpoint_id, Endpoint.tenant_id == tenant.id))
    ep = res.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Endpoint not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(ep, field, value)
    await db.commit()
    await db.refresh(ep)
    cb = await state_store.get_circuit_state(ep.id)
    return EndpointOut(
        id=ep.id,
        name=ep.name,
        url=ep.url,
        secret=ep.secret,
        description=ep.description,
        is_active=ep.is_active,
        rate_limit_per_sec=ep.rate_limit_per_sec,
        max_retries=ep.max_retries,
        timeout_ms=ep.timeout_ms,
        custom_headers=ep.custom_headers or {},
        transform_template=ep.transform_template,
        circuit_state=cb,
        created_at=ep.created_at,
    )


@app.delete("/api/endpoints/{endpoint_id}", status_code=204)
async def delete_endpoint(
    endpoint_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Endpoint).where(Endpoint.id == endpoint_id, Endpoint.tenant_id == tenant.id))
    ep = res.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Endpoint not found")
    await db.delete(ep)
    await db.commit()


@app.get("/api/endpoints/{endpoint_id}/snippets")
async def get_endpoint_snippets(
    endpoint_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Endpoint).where(Endpoint.id == endpoint_id, Endpoint.tenant_id == tenant.id))
    ep = res.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Endpoint not found")
    return verification_snippets(ep.secret)


# --- JSON Schema Registry ---
@app.get("/api/schemas", response_model=list[SchemaOut])
async def list_schemas(tenant: Tenant = Depends(get_current_tenant), db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(EventSchema).where(EventSchema.tenant_id == tenant.id))
    return res.scalars().all()


@app.post("/api/schemas", response_model=SchemaOut, status_code=201)
async def upsert_schema(
    body: SchemaCreate,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(EventSchema).where(EventSchema.tenant_id == tenant.id, EventSchema.event_type == body.event_type)
    )
    existing = res.scalar_one_or_none()
    if existing:
        existing.json_schema = body.json_schema
        existing.description = body.description
        await db.commit()
        await db.refresh(existing)
        return existing

    schema_obj = EventSchema(
        tenant_id=tenant.id,
        event_type=body.event_type,
        json_schema=body.json_schema,
        description=body.description,
    )
    db.add(schema_obj)
    await db.commit()
    await db.refresh(schema_obj)
    return schema_obj


@app.delete("/api/schemas/{schema_id}", status_code=204)
async def delete_schema(
    schema_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(EventSchema).where(EventSchema.id == schema_id, EventSchema.tenant_id == tenant.id))
    obj = res.scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="Schema not found")
    await db.delete(obj)
    await db.commit()


# --- Event Ingestion, History, Stats & Bulk Replay ---
@app.post("/api/events", status_code=202)
async def ingest_event(
    body: EventIngest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    # 1. Verify Endpoint ownership
    ep_res = await db.execute(
        select(Endpoint).where(Endpoint.id == body.endpoint_id, Endpoint.tenant_id == tenant.id)
    )
    endpoint = ep_res.scalar_one_or_none()
    if not endpoint:
        raise HTTPException(status_code=404, detail="Target endpoint not found")

    # 2. Idempotency Shield
    if body.idempotency_key:
        existing_id = await state_store.get_idempotent_event(tenant.id, body.idempotency_key)
        if existing_id:
            return {"event_id": existing_id, "status": "deduplicated", "idempotent": True}

    # 3. JSON Schema Gatekeeper
    schema_res = await db.execute(
        select(EventSchema).where(EventSchema.tenant_id == tenant.id, EventSchema.event_type == body.event_type)
    )
    registered_schema = schema_res.scalar_one_or_none()
    if registered_schema:
        err = validate_event_payload(body.payload, registered_schema.json_schema)
        if err:
            raise HTTPException(status_code=422, detail=err)

    # 4. Payload Transformation
    transformed = (
        apply_transform(body.payload, body.event_type, endpoint.transform_template)
        if endpoint.transform_template
        else None
    )

    event = WebhookEvent(
        tenant_id=tenant.id,
        endpoint_id=endpoint.id,
        event_type=body.event_type,
        priority=body.priority,
        idempotency_key=body.idempotency_key,
        payload=body.payload,
        transformed_payload=transformed,
        status="queued",
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)

    if body.idempotency_key:
        await state_store.set_idempotent_event(tenant.id, body.idempotency_key, event.id)

    EVENTS_INGESTED.labels(priority=body.priority, event_type=body.event_type).inc()
    await state_store.publish_live(
        tenant.id,
        {
            "type": "event_ingested",
            "event_id": event.id,
            "endpoint_id": endpoint.id,
            "event_type": event.event_type,
            "priority": event.priority,
            "status": "queued",
        },
    )
    await event_bus.publish(event.id, priority=event.priority)

    return {"event_id": event.id, "status": "queued", "idempotent": False}


@app.get("/api/events", response_model=list[EventOut])
async def list_events(
    status_filter: str | None = Query(default=None, alias="status"),
    endpoint_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(WebhookEvent)
        .options(selectinload(WebhookEvent.attempts))
        .where(WebhookEvent.tenant_id == tenant.id)
        .order_by(WebhookEvent.created_at.desc())
        .limit(limit)
    )
    if status_filter:
        stmt = stmt.where(WebhookEvent.status == status_filter)
    if endpoint_id:
        stmt = stmt.where(WebhookEvent.endpoint_id == endpoint_id)

    res = await db.execute(stmt)
    return res.scalars().all()


@app.post("/api/events/replay")
async def bulk_replay(
    body: BulkReplayRequest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(WebhookEvent).where(WebhookEvent.tenant_id == tenant.id)
    if body.event_ids:
        stmt = stmt.where(WebhookEvent.id.in_(body.event_ids))
    else:
        stmt = stmt.where(WebhookEvent.status.in_(["dlq", "retrying"]))
    if body.event_type:
        stmt = stmt.where(WebhookEvent.event_type == body.event_type)
    if body.endpoint_id:
        stmt = stmt.where(WebhookEvent.endpoint_id == body.endpoint_id)

    res = await db.execute(stmt)
    events = res.scalars().all()

    if body.override_url and body.endpoint_id:
        ep_res = await db.execute(
            select(Endpoint).where(Endpoint.id == body.endpoint_id, Endpoint.tenant_id == tenant.id)
        )
        ep = ep_res.scalar_one_or_none()
        if ep:
            ep.url = body.override_url

    replayed_ids: list[str] = []
    for ev in events:
        ev.status = "queued"
        ev.attempt_count = 0
        ev.last_error = None
        ev.next_retry_at = None
        replayed_ids.append(ev.id)

    await db.commit()
    for eid in replayed_ids:
        await event_bus.publish(eid, priority="high")

    return {"replayed_count": len(replayed_ids), "event_ids": replayed_ids}


@app.get("/api/stats")
async def get_stats(tenant: Tenant = Depends(get_current_tenant), db: AsyncSession = Depends(get_db)):
    rows = await db.execute(
        select(WebhookEvent.status, func.count(WebhookEvent.id))
        .where(WebhookEvent.tenant_id == tenant.id)
        .group_by(WebhookEvent.status)
    )
    counts = {status_name: count for status_name, count in rows.all()}
    total = sum(counts.values())
    delivered = counts.get("delivered", 0)
    success_rate = round((delivered / total) * 100, 1) if total > 0 else 100.0
    return {
        "total": total,
        "delivered": delivered,
        "retrying": counts.get("retrying", 0),
        "dlq": counts.get("dlq", 0),
        "queued": counts.get("queued", 0),
        "success_rate": success_rate,
    }


@app.websocket("/ws/events")
async def websocket_events(websocket: WebSocket, token: str = Query(...)):
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
        tenant_id = payload.get("sub")
        if not tenant_id:
            await websocket.close(code=4001)
            return
    except JWTError:
        await websocket.close(code=4001)
        return

    await websocket.accept()
    try:
        async for raw_msg in state_store.subscribe_live(tenant_id):
            await websocket.send_text(raw_msg)
    except WebSocketDisconnect:
        return
