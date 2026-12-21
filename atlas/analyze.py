from __future__ import annotations

import json
from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from statistics import median


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    rows = []
    with path.open("r", encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSONL at {path}:{line_number}") from exc
    return rows


def _price(row: dict) -> Decimal | None:
    try:
        return Decimal(str(row["price"]["value"]))
    except Exception:
        return None


def analyze(current: list[dict], history_root: Path) -> dict:
    previous: dict[tuple, dict] = {}
    if history_root.exists():
        for path in sorted(history_root.glob("**/observations.jsonl")):
            for row in read_jsonl(path):
                key = (
                    row.get("provider", {}).get("id"),
                    row.get("entity_id"),
                    row.get("billing_model"),
                    row.get("region_code"),
                    row.get("price", {}).get("unit"),
                    row.get("price", {}).get("currency"),
                )
                old = previous.get(key)
                if old is None or old.get("collected_at", "") < row.get("collected_at", ""):
                    previous[key] = row

    price_changes = []
    for row in current:
        key = (
            row.get("provider", {}).get("id"),
            row.get("entity_id"),
            row.get("billing_model"),
            row.get("region_code"),
            row.get("price", {}).get("unit"),
            row.get("price", {}).get("currency"),
        )
        old = previous.get(key)
        new_price = _price(row)
        old_price = _price(old) if old else None
        if new_price is None or old_price is None or old_price == 0:
            continue
        change_pct = ((new_price - old_price) / old_price) * Decimal("100")
        if change_pct == 0:
            continue
        price_changes.append({
            "provider_id": row["provider"]["id"],
            "entity_id": row["entity_id"],
            "gpu_model": row.get("gpu_model"),
            "region_code": row.get("region_code"),
            "billing_model": row["billing_model"],
            "price_unit": row["price"]["unit"],
            "currency": row["price"]["currency"],
            "previous_value": str(old_price),
            "current_value": str(new_price),
            "change_percent": str(change_pct.quantize(Decimal("0.01"))),
            "previous_observed_at": old["collected_at"],
            "current_observed_at": row["collected_at"],
        })

    groups: dict[tuple, list[dict]] = defaultdict(list)
    for row in current:
        # GPU family is a discovery lens only; exact board variants remain visible below.
        key = (
            row.get("gpu_family"),
            row.get("billing_model"),
            row.get("price", {}).get("unit"),
            row.get("price", {}).get("currency"),
        )
        groups[key].append(row)

    cross_provider = []
    for key, rows in groups.items():
        providers = sorted({row["provider"]["id"] for row in rows})
        prices = [_price(row) for row in rows]
        prices = [value for value in prices if value is not None]
        if len(providers) < 2 or not prices:
            continue
        cross_provider.append({
            "gpu_family": key[0],
            "billing_model": key[1],
            "price_unit": key[2],
            "currency": key[3],
            "provider_count": len(providers),
            "providers": providers,
            "observed_models": sorted({str(row.get("gpu_model")) for row in rows}),
            "listing_count": len(rows),
            "minimum": str(min(prices)),
            "median": str(median(prices)),
            "maximum": str(max(prices)),
            "warning": "Family-level discovery signal only; board variants, region, performance, service levels and capacity may differ.",
        })

    return {
        "schema": "atlas.market-signals.v1",
        "signals": {
            "price_changes": price_changes,
            "cross_provider_price_spreads": cross_provider,
        },
        "counts": {
            "price_changes": len(price_changes),
            "cross_provider_groups": len(cross_provider),
            "current_observations": len(current),
        },
    }
