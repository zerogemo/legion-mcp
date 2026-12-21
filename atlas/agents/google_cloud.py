from __future__ import annotations

import re

from atlas.htmlutil import html_tables
from atlas.net import fetch
from atlas.schema import make_observation, utc_now


AGENT_ID = "gpu-price-google-cloud"
SOURCE_URL = "https://cloud.google.com/products/compute/gpus-pricing?hl=en"
MONEY_RE = re.compile(r"\$([0-9]+(?:\.[0-9]+)?)")
MEMORY_RE = re.compile(r"(\d{1,3})\s*GB", re.IGNORECASE)


def _first_price(cell: str):
    match = MONEY_RE.search(cell)
    return match.group(1) if match else None


def parse(body: bytes, *, collected_at: str, body_sha256: str, last_modified: str | None = None):
    observations = []
    table_rows = html_tables(body)
    for row in table_rows:
        if len(row) < 4:
            continue
        model_cell = row[0].strip()
        count_cell = row[1].strip()
        memory_cell = row[2].strip()
        if not model_cell.lower().startswith("nvidia "):
            continue
        if not re.search(r"\b1\s*GPU\b", count_cell, re.IGNORECASE):
            continue
        model = model_cell.replace("NVIDIA ", "", 1).strip()
        memory = MEMORY_RE.search(memory_cell)
        gpu_memory = int(memory.group(1)) if memory else None
        price = _first_price(row[3])
        if not price:
            continue
        excerpt = " | ".join(row[:6])
        common = {
            "provider_id": "google-cloud",
            "provider_name": "Google Cloud",
            "agent_id": AGENT_ID,
            "entity_id": f"gcp-compute-gpu:{model.lower().replace(' ', '-')}",
            "resource_name": model_cell,
            "gpu_model": model,
            "gpu_memory_gb": gpu_memory,
            "gpu_count": 1,
            "region": None,
            "region_code": None,
            "currency": "USD",
            "unit": "GPU-hour",
            "collected_at": collected_at,
            "source_url": SOURCE_URL,
            "source_body_sha256": body_sha256,
            "source_last_modified": last_modified,
            "source_excerpt": excerpt,
            "source_metadata": {"price_scope": "GPU attachment charge only; VM, storage and network excluded", "region_scope": "regional price schedule; consult source for zone eligibility"},
        }
        observations.append(make_observation(**common, billing_model="on_demand", price_value=price))
        if len(row) > 4:
            commitment = _first_price(row[4])
            if commitment:
                observations.append(make_observation(**common, billing_model="committed_1y", price_value=commitment))
        if len(row) > 5:
            commitment = _first_price(row[5])
            if commitment:
                observations.append(make_observation(**common, billing_model="committed_3y", price_value=commitment))
    if not observations:
        raise ValueError("Google Cloud parser found no one-GPU price rows; source layout may have changed.")
    return observations


def run(collected_at: str | None = None):
    response = fetch(SOURCE_URL)
    return parse(
        response.body,
        collected_at=collected_at or utc_now(),
        body_sha256=response.body_sha256,
        last_modified=response.last_modified,
    )
