from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any


SCHEMA_VERSION = "atlas.observation.v1"
ALLOWED_UNITS = {"GPU-hour", "instance-hour"}
ALLOWED_BILLING = {"on_demand", "preemptible", "spot", "committed_1y", "committed_3y", "unknown"}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def canonical_json(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sha256_hex(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def gpu_family(model: str | None) -> str | None:
    if not model:
        return None
    upper = model.upper().replace("NVIDIA", "").strip()
    for family in ("B300", "B200", "GB200", "H200", "H100", "A100", "L40S", "L40", "L4", "T4", "V100", "P100", "P4"):
        if family in upper:
            return family
    if "RTX PRO 6000" in upper or "PRO 6000" in upper:
        return "RTX PRO 6000"
    if "RTX 5090" in upper:
        return "RTX 5090"
    if "RTX 6000 ADA" in upper:
        return "RTX 6000 ADA"
    return upper


def decimal_text(value: Any) -> str:
    try:
        number = Decimal(str(value).replace(",", "").replace("$", "").strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid price value: {value!r}") from exc
    if not number.is_finite() or number < 0:
        raise ValueError(f"Price must be finite and non-negative: {value!r}")
    return format(number.normalize(), "f")


def make_observation(
    *,
    provider_id: str,
    provider_name: str,
    agent_id: str,
    entity_id: str,
    resource_name: str,
    gpu_model: str | None,
    gpu_memory_gb: int | None,
    gpu_count: int | None,
    region: str | None,
    region_code: str | None,
    billing_model: str,
    price_value: Any,
    currency: str,
    unit: str,
    collected_at: str,
    source_url: str,
    source_body_sha256: str,
    source_excerpt: str,
    source_last_modified: str | None = None,
    source_effective_at: str | None = None,
    source_metadata: dict[str, Any] | None = None,
    price_comparator: str = "exact",
) -> dict[str, Any]:
    if unit not in ALLOWED_UNITS:
        raise ValueError(f"Unsupported price unit: {unit}")
    if billing_model not in ALLOWED_BILLING:
        raise ValueError(f"Unsupported billing model: {billing_model}")
    if not re.fullmatch(r"[A-Z]{3}", currency):
        raise ValueError(f"Invalid currency code: {currency}")
    amount = decimal_text(price_value)
    excerpt_hash = sha256_hex(source_excerpt.encode("utf-8"))
    identity = {
        "provider_id": provider_id,
        "entity_id": entity_id,
        "billing_model": billing_model,
        "price": amount,
        "currency": currency,
        "unit": unit,
        "region_code": region_code,
        "collected_at": collected_at,
        "source_body_sha256": source_body_sha256,
    }
    observation_id = sha256_hex(canonical_json(identity))
    return {
        "schema": SCHEMA_VERSION,
        "observation_id": observation_id,
        "collected_at": collected_at,
        "provider": {"id": provider_id, "name": provider_name},
        "agent_id": agent_id,
        "entity_id": entity_id,
        "resource_name": resource_name,
        "gpu_model": gpu_model,
        "gpu_family": gpu_family(gpu_model),
        "gpu_memory_gb": gpu_memory_gb,
        "gpu_count": gpu_count,
        "region": region,
        "region_code": region_code,
        "billing_model": billing_model,
        "price": {
            "value": amount,
            "currency": currency,
            "unit": unit,
            "comparator": price_comparator,
            "basis": "per_gpu" if unit == "GPU-hour" else "per_instance",
        },
        "capacity_status": "not_observed",
        "source": {
            "url": source_url,
            "body_sha256": source_body_sha256,
            "excerpt": source_excerpt[:1200],
            "excerpt_sha256": excerpt_hash,
            "last_modified": source_last_modified,
            "effective_at": source_effective_at,
            "metadata": source_metadata or {},
        },
    }
