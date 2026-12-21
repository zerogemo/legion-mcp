from __future__ import annotations

from datetime import datetime
import re

from atlas.htmlutil import html_text
from atlas.net import fetch
from atlas.schema import make_observation, utc_now


AGENT_ID = "gpu-price-runpod"
SOURCE_URL = "https://www.runpod.io/pricing"
PRICE_RE = re.compile(r"\$(\d+(?:\.\d+)?)\s*/\s*hr", re.IGNORECASE)
GPU_RE = re.compile(
    r"(RTX\s+Pro\s+6000|RTX\s+6000\s+Ada|RTX\s+A6000|RTX\s+5090|H100\s+NVL|H100\s+PCIe|H100\s+SXM|A100\s+PCIe|A100\s+SXM|Pro\s+6000\s+MIG\s+48GB|Pro\s+6000\s+MIG\s+24GB|B300|B200|H200|L40S|L40|L4|A40|A30|A10|T4)",
    re.IGNORECASE,
)


def parse(body: bytes, *, collected_at: str, body_sha256: str, last_modified: str | None = None):
    text = html_text(body)
    updated_match = re.search(r"Updated\s+([A-Z][a-z]+\s+\d{1,2},\s+\d{4})", text)
    source_updated = None
    if updated_match:
        try:
            source_updated = datetime.strptime(updated_match.group(1), "%B %d, %Y").date().isoformat()
        except ValueError:
            source_updated = None

    observations = []
    for price_match in PRICE_RE.finditer(text):
        left = text[max(0, price_match.start() - 520):price_match.start()]
        models = list(GPU_RE.finditer(left))
        if not models:
            continue
        model = " ".join(models[-1].group(1).split())
        prefix = left[max(0, models[-1].start()):]
        memory_matches = re.findall(r"(\d{1,3})\s*GB\s*(?:VRAM|HBM[23e]*|GDDR[567]*)", prefix, re.IGNORECASE)
        vram = int(memory_matches[0]) if memory_matches else None
        ram_matches = re.findall(r"(\d{1,4})\s*GB\s*RAM", prefix, re.IGNORECASE)
        ram = int(ram_matches[0]) if ram_matches else None
        excerpt = " | ".join(x for x in [model, f"VRAM={vram}GB" if vram else None, f"RAM={ram}GB" if ram else None, price_match.group(0)] if x)
        observations.append(make_observation(
            provider_id="runpod",
            provider_name="RunPod",
            agent_id=AGENT_ID,
            entity_id=f"runpod-pods:{model.lower().replace(' ', '-')}",
            resource_name=model,
            gpu_model=model,
            gpu_memory_gb=vram,
            gpu_count=1,
            region=None,
            region_code=None,
            billing_model="on_demand",
            price_value=price_match.group(1),
            currency="USD",
            unit="GPU-hour",
            collected_at=collected_at,
            source_url=SOURCE_URL,
            source_body_sha256=body_sha256,
            source_excerpt=excerpt,
            source_last_modified=last_modified,
            source_effective_at=source_updated,
            source_metadata={"offering": "Pods", "display_price_unit": "per hour", "ram_gb": ram, "region_scope": "30+ regions; individual offer placement not enumerated on pricing page"},
        ))
    if not observations:
        raise ValueError("RunPod parser found no hourly GPU cards; source layout may have changed.")
    return observations


def run(collected_at: str | None = None):
    response = fetch(SOURCE_URL)
    return parse(
        response.body,
        collected_at=collected_at or utc_now(),
        body_sha256=response.body_sha256,
        last_modified=response.last_modified,
    )
