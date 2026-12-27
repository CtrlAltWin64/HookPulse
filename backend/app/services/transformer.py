from typing import Any

from jsonschema import ValidationError, validate


def validate_event_payload(payload: dict[str, Any], json_schema: dict[str, Any]) -> str | None:
    """Validate payload against registered JSON Schema. Returns error message or None."""
    try:
        validate(instance=payload, schema=json_schema)
        return None
    except ValidationError as exc:
        path = ".".join(str(p) for p in exc.path) or "root"
        return f"Schema validation failed at '{path}': {exc.message}"


def _resolve_path(data: dict[str, Any], path: str) -> Any:
    current: Any = data
    for key in path.split("."):
        if isinstance(current, dict) and key in current:
            current = current[key]
        else:
            return None
    return current


def apply_transform(payload: dict[str, Any], event_type: str, template: dict[str, Any] | None) -> dict[str, Any]:
    """Transform payload using endpoint mapping rules (supports `{{payload.x}}` and `{{event_type}}`)."""
    if not template:
        return payload

    def render(value: Any) -> Any:
        if isinstance(value, dict):
            return {k: render(v) for k, v in value.items()}
        if isinstance(value, list):
            return [render(v) for v in value]
        if isinstance(value, str):
            rendered = value.replace("{{event_type}}", event_type)
            if rendered.startswith("{{payload.") and rendered.endswith("}}") and rendered.count("{{") == 1:
                resolved = _resolve_path(payload, rendered[10:-2])
                return resolved if resolved is not None else rendered
            # Inline string interpolation for templates like "Order {{payload.order_id}} paid"
            import re

            def _sub(match: re.Match[str]) -> str:
                res = _resolve_path(payload, match.group(1))
                return str(res) if res is not None else match.group(0)

            return re.sub(r"\{\{payload\.([a-zA-Z0-9_.]+)\}\}", _sub, rendered)
        return value

    result = render(template)
    return result if isinstance(result, dict) else payload
