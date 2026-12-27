import hashlib
import hmac
import time


def sign_payload(secret: str, payload_bytes: bytes, timestamp: int | None = None) -> tuple[str, int]:
    """Generate Stripe-style HMAC-SHA256 signature header `t=<ts>,v1=<hex>`."""
    ts = timestamp or int(time.time())
    signed_content = f"{ts}.".encode("utf-8") + payload_bytes
    signature = hmac.new(secret.encode("utf-8"), signed_content, hashlib.sha256).hexdigest()
    return f"t={ts},v1={signature}", ts


def verification_snippets(secret: str) -> dict[str, str]:
    """Return copy-pasteable verification snippets for Python and Node.js receivers."""
    python_code = f'''import hmac, hashlib, time

def verify_hookpulse_signature(payload_bytes: bytes, header: str, secret: str = "{secret}") -> bool:
    parts = dict(item.split("=", 1) for item in header.split(","))
    ts = int(parts["t"])
    if abs(time.time() - ts) > 300:  # 5-minute replay-attack window
        return False
    expected = hmac.new(secret.encode(), f"{{ts}}.".encode() + payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts["v1"])
'''
    node_code = f'''import crypto from "crypto";

export function verifyHookPulseSignature(rawBody, header, secret = "{secret}") {{
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const ts = Number(parts.t);
  if (Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${{ts}}.${{rawBody}}`)
    .digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}}
'''
    return {"python": python_code, "node": node_code}
