#!/usr/bin/env python3
"""Check the published procurement receipt contract fixture without dependencies."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_PATH = ROOT / "schemas" / "procurement-batch-receipt.schema.json"
FIXTURE_PATH = ROOT / "schemas" / "examples" / "procurement-batch.receipt.example.json"


def load(path: Path):
    with path.open(encoding="utf-8") as stream:
        return json.load(stream)


def digest(value: object) -> str:
    canonical = json.dumps(
        value, sort_keys=True, separators=(",", ":"), ensure_ascii=True
    )
    return hashlib.sha256(canonical.encode("ascii")).hexdigest()


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"FAIL: {message}")


def main() -> None:
    schema = load(SCHEMA_PATH)
    document = load(FIXTURE_PATH)

    require(
        schema.get("$schema") == "https://json-schema.org/draft/2020-12/schema",
        "receipt schema is not Draft 2020-12",
    )
    require(
        schema.get("$id", "").endswith("/schemas/procurement-batch-receipt.schema.json"),
        "receipt schema $id is not canonical",
    )
    require(
        schema.get("properties", {}).get("receipt", {}).get("properties", {})
        .get("schema", {}).get("const") == "legion-procurement-batch/1",
        "receipt schema contract identifier drifted",
    )

    receipt = document.get("receipt")
    require(isinstance(receipt, dict), "fixture has no receipt object")
    require(receipt.get("schema") == "legion-procurement-batch/1", "fixture contract identifier mismatch")
    rows = receipt.get("rows")
    require(isinstance(rows, list) and 1 <= len(rows) <= 100, "fixture rows are invalid")
    statuses = [row.get("status") for row in rows if isinstance(row, dict)]
    require(len(statuses) == len(rows), "fixture contains a non-object row")
    require(
        statuses == ["compared", "invalid_request", "no_comparable_offers"],
        "fixture no longer covers the expected three row states",
    )

    for row in rows:
        status = row["status"]
        if status in ("compared", "no_comparable_offers"):
            evidence = row.get("evidence")
            require(isinstance(evidence, dict), f"{status} row has no evidence")
            require(row.get("sha256") == digest(evidence), f"{status} row digest mismatch")
            comparable = evidence.get("comparable")
            lowest = evidence.get("lowest_comparable_quote_ids")
            require(isinstance(comparable, list), f"{status} comparable is not an array")
            require(isinstance(lowest, list), f"{status} lowest IDs are not an array")
            if status == "compared":
                require(bool(comparable) and bool(lowest), "compared row has no selected comparable offer")
            else:
                require(not comparable and not lowest, "no-comparable row unexpectedly selects an offer")
        elif status == "invalid_request":
            require(isinstance(row.get("issues"), list) and bool(row["issues"]), "invalid row has no issues")

    require(document.get("sha256") == digest(receipt), "batch envelope digest mismatch")
    print(
        "PASS: Draft 2020-12 contract metadata, 3 fixture row states, "
        "row SHA-256 digests and batch SHA-256 digest"
    )


if __name__ == "__main__":
    main()
