from __future__ import annotations

import re

from atlas.htmlutil import html_text
from atlas.net import fetch
from atlas.schema import make_observation, utc_now


AGENT_ID = "gpu-price-nebius"
SOURCE_URL = "https://nebius.com/prices"
GPU_ROW = re.compile(r"^NVIDIA\s+.+", re.IGNORECASE)
PRICE_RE = re.compile(r"(?:from\s*)?\$([0-9]+(?:\.[0-9]+)?)", re.IGNORECASE)


def _price(line: str):
    match = PRICE_RE.search(line or "")
    if not match:
        return None
    return match.group(1), "from" if line.strip().lower().startswith("from") else "exact"


def parse(body: bytes, *, collected_at: str, body_sha256: str, last_modified: str | None = None):
    lines = [line.strip() for line in html_text(body).splitlines() if line.strip()]
    observations = []
    for index, line in enumerate(lines):
        if not GPU_ROW.match(line):
            continue
        tail = lines[index + 1:index + 6]
        if len(tail) < 4:
            continue
        vcpus, ram, preemptible_text, ondemand_text = tail[:4]
        preemptible = _price(preemptible_text)
        ondemand = _price(ondemand_text)
        model = line.removeprefix("NVIDIA ").strip()
        common = {
            "provider_id": "nebius",
            "provider_name": "Nebius",
            "agent_id": AGENT_ID,
            "resource_name": line,
            "gpu_model": model,
            "gpu_memory_gb": None,
            "gpu_count": 1,
            "region": None,
            "region_code": None,
            "currency": "USD",
            "unit": "GPU-hour",
            "collected_at": collected_at,
            "source_url": SOURCE_URL,
            "source_body_sha256": body_sha256,
            "source_last_modified": last_modified,
        }
        excerpt = f"{line} | vCPUs={vcpus} | RAM_GB={ram} | preemptible={preemptible_text} | on_demand={ondemand_text}"
        metadata = {"vcpus": vcpus, "ram_gb": ram, "region_scope": "provider pricing page; no region-specific price attached"}
        for billing, parsed in (("preemptible", preemptible), ("on_demand", ondemand)):
            if not parsed:
                continue
            value, comparator = parsed
            observations.append(make_observation(
                **common,
                entity_id=f"nebius:{model.lower().replace(' ', '-')}",
                billing_model=billing,
                price_value=value,
                source_excerpt=excerpt,
                source_metadata=metadata,
                price_comparator=comparator,
            ))
    if not observations:
        raise ValueError("Nebius parser found no GPU pricing rows; source layout may have changed.")
    return observations


def run(collected_at: str | None = None):
    response = fetch(SOURCE_URL)
    return parse(
        response.body,
        collected_at=collected_at or utc_now(),
        body_sha256=response.body_sha256,
        last_modified=response.last_modified,
    )
