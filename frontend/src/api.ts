const API_BASE = "";

export interface AuthUser {
  access_token: string;
  tenant_id: string;
  name: string;
  email: string;
  api_key?: string;
}

export interface Endpoint {
  id: string;
  name: string;
  url: string;
  secret: string;
  description: string;
  is_active: boolean;
  rate_limit_per_sec: number;
  max_retries: number;
  timeout_ms: number;
  custom_headers: Record<string, string>;
  transform_template: Record<string, unknown> | null;
  circuit_state: string;
  created_at: string;
}

export interface DeliveryAttempt {
  id: string;
  attempt_number: number;
  status_code: number | null;
  response_body: string | null;
  latency_ms: number;
  error_message: string | null;
  created_at: string;
}

export interface WebhookEvent {
  id: string;
  endpoint_id: string;
  event_type: string;
  priority: "high" | "normal";
  idempotency_key: string | null;
  payload: Record<string, unknown>;
  transformed_payload: Record<string, unknown> | null;
  status: "queued" | "delivering" | "delivered" | "retrying" | "dlq";
  attempt_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  created_at: string;
  delivered_at: string | null;
  attempts: DeliveryAttempt[];
}

export interface EventSchema {
  id: string;
  event_type: string;
  json_schema: Record<string, unknown>;
  description: string;
  created_at: string;
}

export interface Stats {
  total: number;
  delivered: number;
  retrying: number;
  dlq: number;
  queued: number;
  success_rate: number;
}

export interface SimulatorState {
  mode: "healthy" | "slow" | "flaky" | "dead";
  delay_ms: number;
  failure_rate: number;
  recent_deliveries?: Array<{
    received_at: string;
    event: string;
    event_id: string;
    mode: string;
    outcome: string;
    payload_preview: string;
  }>;
}

async function req<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  register: (email: string, name: string, password: string) =>
    req<AuthUser>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, name, password }) }),
  login: (email: string, password: string) =>
    req<AuthUser>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  rotateKey: (token: string) => req<{ api_key: string; prefix: string }>("/api/auth/rotate-key", { method: "POST" }, token),
  getStats: (token: string) => req<Stats>("/api/stats", {}, token),
  getEndpoints: (token: string) => req<Endpoint[]>("/api/endpoints", {}, token),
  createEndpoint: (token: string, body: Partial<Endpoint>) =>
    req<Endpoint>("/api/endpoints", { method: "POST", body: JSON.stringify(body) }, token),
  deleteEndpoint: (token: string, id: string) =>
    req<void>(`/api/endpoints/${id}`, { method: "DELETE" }, token),
  getSnippets: (token: string, id: string) =>
    req<{ python: string; node: string }>(`/api/endpoints/${id}/snippets`, {}, token),
  getEvents: (token: string, status?: string) =>
    req<WebhookEvent[]>(`/api/events${status ? `?status=${status}` : ""}`, {}, token),
  ingestEvent: (
    token: string,
    body: {
      endpoint_id: string;
      event_type: string;
      priority: "high" | "normal";
      idempotency_key?: string;
      payload: Record<string, unknown>;
    }
  ) => req<{ event_id: string; status: string; idempotent: boolean }>("/api/events", { method: "POST", body: JSON.stringify(body) }, token),
  replayEvents: (token: string, body: { event_ids?: string[] }) =>
    req<{ replayed_count: number }>("/api/events/replay", { method: "POST", body: JSON.stringify(body) }, token),
  getSchemas: (token: string) => req<EventSchema[]>("/api/schemas", {}, token),
  upsertSchema: (token: string, body: { event_type: string; json_schema: Record<string, unknown>; description: string }) =>
    req<EventSchema>("/api/schemas", { method: "POST", body: JSON.stringify(body) }, token),
  deleteSchema: (token: string, id: string) =>
    req<void>(`/api/schemas/${id}`, { method: "DELETE" }, token),
  getSimulator: () => req<SimulatorState>("/api/simulator/config"),
  setSimulator: (body: SimulatorState) =>
    req<SimulatorState>("/api/simulator/config", { method: "POST", body: JSON.stringify(body) }),
};
