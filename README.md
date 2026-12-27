# HookPulse — Resilient Distributed Webhook & Event Delivery Platform

HookPulse is a production-grade webhook delivery control plane built with **FastAPI**, **Apache Kafka (Redpanda)**, **Redis**, **PostgreSQL**, **Prometheus/Grafana**, and a **React + TypeScript** dashboard.

## Key Capabilities
- **Priority Event Streaming:** `high` and `normal` priority lanes prevent analytics bursts from delaying critical payment events.
- **Circuit Breaker (`CLOSED -> OPEN -> HALF_OPEN`):** Automatically trips when a receiver fails repeatedly, pausing delivery and auto-recovering without hammering dead servers.
- **Egress Rate Limiting:** Per-endpoint sliding-window rate caps protect downstream customer servers from accidental DDoS during backlog drains.
- **Exponential Backoff + Dead-Letter Queue (DLQ):** Failed events retry with jittered backoff before landing in the DLQ for **1-click Time-Travel Bulk Replay**.
- **Idempotency Shield & JSON Schema Gatekeeper:** Deduplicates repeated `Idempotency-Key` requests in Redis and rejects malformed payloads at the API gate (`422`).
- **Payload Transformation & HMAC-SHA256 Signing:** Signs every delivery (`X-HookPulse-Signature: t=...,v1=...`) and includes Python/Node.js verification snippets.
- **Built-in Chaos & Receiver Simulator:** Toggle a simulated receiver between `healthy`, `slow`, `flaky`, and `dead` directly from the UI to watch retries, circuit breakers, and DLQ recovery live.

## Quickstart (Zero-Setup Local Mode)
1. **Backend:**
   ```powershell
   cd backend
   .\.venv\Scripts\uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend:**
   ```powershell
   cd frontend
   npm run dev
   ```
3. Open `http://localhost:5173` and click **Launch Instant Demo Workspace**.

## Full Distributed Stack (Docker Compose)
Runs **PostgreSQL + Redis + Redpanda (Kafka) + FastAPI + Worker + Prometheus + Grafana + React**:
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173`
- API & Docs: `http://localhost:8000/docs`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001` (admin / admin)

## Testing & Load Benchmarking
- **Pytest suite:** `cd backend && pytest -v`
- **k6 Load Test:** `k6 run -e API_KEY=<key> -e ENDPOINT_ID=<id> loadtest/k6_ingest.js`
