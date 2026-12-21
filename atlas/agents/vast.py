from __future__ import annotations

import json
import os
from urllib.parse import urlencode

from atlas.net import fetch
from atlas.schema import make_observation, utc_now


AGENT_ID = "gpu-offer-vast"
API_ROOT = "https://cloud.vast.ai/api/v0/bundles/"
GPU_QUERIES = ("H100_SXM", "H100_PCIe", "H200", "B200", "A100")


def run(collected_at: str | None = None):
    token = os.environ.get("VAST_API_KEY", "").strip()
    if not token:
        return [], [{"status": "skipped", "reason": "VAST_API_KEY_NOT_CONFIGURED"}]

    collected_at = collected_at or utc_now()
    observations = []
    warnings = []
    for gpu_name in GPU_QUERIES:
        query = urlencode({"q": json.dumps({"gpu_name": gpu_name})})
        url = API_ROOT + "?" + query
        try:
            response = fetch(
                url,
                max_bytes=5_000_000,
                timeout=30,
                headers={"Authorization": f"Bearer {token}"},
            )
            payload = response.json()
            offers = payload.get("offers", []) if isinstance(payload, dict) else []
            for offer in offers:
                amount = offer.get("dph_total")
                if amount is None:
                    continue
                count = offer.get("num_gpus")
                try:
                    count = int(count) if count is not None else None
                except (TypeError, ValueError):
                    count = None
                memory = offer.get("gpu_mem")
                try:
                    memory = int(memory) if memory is not None else None
                except (TypeError, ValueError):
                    memory = None
                name = str(offer.get("gpu_name") or gpu_name)
                offer_id = str(offer.get("id") or offer.get("machine_id") or "unknown")
                excerpt_fields = {
                    "offer_id": offer_id,
                    "gpu_name": name,
                    "num_gpus": count,
                    "dph_total": amount,
                    "geolocation": offer.get("geolocation"),
                    "rentable": offer.get("rentable"),
                    "reliability": offer.get("reliability"),
                    "inet_up": offer.get("inet_up"),
                    "inet_down": offer.get("inet_down"),
                    "gpu_mem": memory,
                }
                observations.append(make_observation(
                    provider_id="vast-ai",
                    provider_name="Vast.ai",
                    agent_id=AGENT_ID,
                    entity_id=f"vast-offer:{offer_id}",
                    resource_name=f"{name} x{count}" if count else name,
                    gpu_model=name,
                    gpu_memory_gb=memory,
                    gpu_count=count,
                    region=str(offer.get("geolocation") or "") or None,
                    region_code=None,
                    billing_model="on_demand",
                    price_value=amount,
                    currency="USD",
                    unit="instance-hour",
                    collected_at=collected_at,
                    source_url=response.url,
                    source_body_sha256=response.body_sha256,
                    source_excerpt=json.dumps(excerpt_fields, sort_keys=True),
                    source_last_modified=response.last_modified,
                    source_metadata={
                        "offer_id": offer_id,
                        "rentable": offer.get("rentable"),
                        "provider_reliability": offer.get("reliability"),
                        "network_up_mbps": offer.get("inet_up"),
                        "network_down_mbps": offer.get("inet_down"),
                        "gpu_query": gpu_name,
                        "price_scope": "whole marketplace offer; per-instance total",
                    },
                ))
        except Exception as exc:
            warnings.append({"target": gpu_name, "error_type": type(exc).__name__, "message": str(exc)[:240]})
    if not observations and warnings:
        raise RuntimeError(f"Vast.ai offer API failed for all GPU targets ({len(warnings)} errors)")
    return observations, warnings
