from prometheus_client import Counter, Histogram

EVENTS_INGESTED = Counter(
    "hookpulse_events_ingested_total",
    "Total webhook events ingested",
    ["priority", "event_type"],
)

DELIVERY_ATTEMPTS = Counter(
    "hookpulse_delivery_attempts_total",
    "Total HTTP delivery attempts",
    ["outcome"],
)

DELIVERY_LATENCY = Histogram(
    "hookpulse_delivery_latency_seconds",
    "Webhook HTTP delivery latency in seconds",
    buckets=(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0),
)

CIRCUIT_TRIPS = Counter(
    "hookpulse_circuit_breaker_trips_total",
    "Total times an endpoint circuit breaker tripped OPEN",
)

DLQ_EVENTS = Counter(
    "hookpulse_dlq_events_total",
    "Total events moved to Dead-Letter Queue",
)
