from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


class TenantRegister(BaseModel):
    email: EmailStr
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class TenantLogin(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    tenant_id: str
    name: str
    email: str
    api_key: str | None = None


class EndpointCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=4, max_length=1024)
    description: str = ""
    rate_limit_per_sec: int = Field(default=25, ge=1, le=500)
    max_retries: int = Field(default=5, ge=0, le=10)
    timeout_ms: int = Field(default=5000, ge=500, le=30000)
    custom_headers: dict[str, str] = Field(default_factory=dict)
    transform_template: dict[str, Any] | None = None


class EndpointUpdate(BaseModel):
    name: str | None = None
    url: str | None = None
    description: str | None = None
    is_active: bool | None = None
    rate_limit_per_sec: int | None = Field(default=None, ge=1, le=500)
    max_retries: int | None = Field(default=None, ge=0, le=10)
    timeout_ms: int | None = Field(default=None, ge=500, le=30000)
    custom_headers: dict[str, str] | None = None
    transform_template: dict[str, Any] | None = None


class EndpointOut(BaseModel):
    id: str
    name: str
    url: str
    secret: str
    description: str
    is_active: bool
    rate_limit_per_sec: int
    max_retries: int
    timeout_ms: int
    custom_headers: dict[str, str]
    transform_template: dict[str, Any] | None
    circuit_state: str = "CLOSED"
    created_at: datetime


class SchemaCreate(BaseModel):
    event_type: str = Field(min_length=1, max_length=120)
    json_schema: dict[str, Any]
    description: str = ""


class SchemaOut(BaseModel):
    id: str
    event_type: str
    json_schema: dict[str, Any]
    description: str
    created_at: datetime


class EventIngest(BaseModel):
    endpoint_id: str
    event_type: str = Field(min_length=1, max_length=120)
    priority: Literal["high", "normal"] = "normal"
    idempotency_key: str | None = Field(default=None, max_length=128)
    payload: dict[str, Any]


class DeliveryAttemptOut(BaseModel):
    id: str
    attempt_number: int
    status_code: int | None
    response_body: str | None
    latency_ms: int
    error_message: str | None
    created_at: datetime


class EventOut(BaseModel):
    id: str
    endpoint_id: str
    event_type: str
    priority: str
    idempotency_key: str | None
    payload: dict[str, Any]
    transformed_payload: dict[str, Any] | None
    status: str
    attempt_count: int
    next_retry_at: datetime | None
    last_error: str | None
    created_at: datetime
    delivered_at: datetime | None
    attempts: list[DeliveryAttemptOut] = []


class BulkReplayRequest(BaseModel):
    event_ids: list[str] | None = None
    event_type: str | None = None
    endpoint_id: str | None = None
    override_url: str | None = None


class SimulatorConfig(BaseModel):
    mode: Literal["healthy", "slow", "flaky", "dead"] = "healthy"
    delay_ms: int = Field(default=2500, ge=0, le=10000)
    failure_rate: float = Field(default=0.5, ge=0.0, le=1.0)
