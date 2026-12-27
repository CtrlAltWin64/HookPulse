import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "10s", target: 20 },
    { duration: "20s", target: 50 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<50"],
    http_req_failed: ["rate<0.01"],
  },
};

const API_URL = __ENV.API_URL || "http://localhost:8000";
const API_KEY = __ENV.API_KEY || "";
const ENDPOINT_ID = __ENV.ENDPOINT_ID || "";

export default function () {
  const payload = JSON.stringify({
    endpoint_id: ENDPOINT_ID,
    event_type: "order.paid",
    priority: Math.random() > 0.7 ? "high" : "normal",
    payload: { order_id: `ord_${__VU}_${__ITER}`, amount: 499 },
  });

  const res = http.post(`${API_URL}/api/events`, payload, {
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": API_KEY,
    },
  });

  check(res, { "accepted 202": (r) => r.status === 202 });
  sleep(0.05);
}
