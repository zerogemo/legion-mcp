#!/usr/bin/env python3
"""Verify a LEGION procurement batch receipt's shape and SHA-256 integrity.

This independent reference verifier uses only the Python standard library. It
does not authenticate suppliers, prove who created a receipt, or recalculate
the quote comparison. For independent recalculation, use the buyer CLI with a
trusted copy of the original request.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

CONTRACT = "legion-procurement-batch/1"
METHOD = "legion.landed-quote.v1"
HASH_RE = re.compile(r"^[a-f0-9]{64}$")
IDENTIFIER_RE = re.compile(r"^[A-Za-z0-9_-]{1,48}$")
CURRENCY_RE = re.compile(r"^[A-Z]{3}$")
REQUEST_KEYS = {
    "item_id", "delivery_zone", "quantity", "currency", "tax_basis",
    "max_delivery_days", "decision_date", "quotes",
}
QUOTE_KEYS = {
    "quote_id", "item_id", "delivery_zone", "currency", "tax_basis",
    "units_per_pack", "price_per_pack_minor", "shipping_minor",
    "other_fees_minor", "minimum_packs", "pack_increment",
    "available_packs", "delivery_days", "valid_through",
}
EVIDENCE_KEYS = {
    "method", "input", "comparable", "excluded",
    "lowest_comparable_quote_ids",
}


def _fail(message: str) -> None:
    raise ValueError(message)


def _object(value: Any, required: set[str], where: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        _fail(f"{where} must be an object")
    missing = required - value.keys()
    extra = value.keys() - required
    if missing:
        _fail(f"{where} is missing keys: {sorted(missing)}")
    if extra:
        _fail(f"{where} has unexpected keys: {sorted(extra)}")
    return value


def _integer(value: Any, where: str, minimum: int, maximum: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        _fail(f"{where} must be an integer")
    if not minimum <= value <= maximum:
        _fail(f"{where} is outside [{minimum}, {maximum}]")
    return value


def _identifier(value: Any, where: str) -> str:
    if not isinstance(value, str) or not IDENTIFIER_RE.fullmatch(value):
        _fail(f"{where} is not a valid LEGION identifier")
    return value


def _date(value: Any, where: str, nullable: bool = False) -> None:
    if nullable and value is None:
        return
    if not isinstance(value, str):
        _fail(f"{where} must be an ISO date" + (" or null" if nullable else ""))
    try:
        dt.date.fromisoformat(value)
    except ValueError:
        _fail(f"{where} must be an ISO date")


def canonical_digest(value: Any) -> str:
    try:
        canonical = json.dumps(
            value, sort_keys=True, separators=(",", ":"),
            ensure_ascii=True, allow_nan=False,
        )
    except (TypeError, ValueError) as exc:
        _fail(f"value cannot be canonicalized: {exc}")
    return hashlib.sha256(canonical.encode("ascii")).hexdigest()


def _verify_request(value: Any, where: str) -> None:
    request = _object(value, REQUEST_KEYS, where)
    _identifier(request["item_id"], f"{where}.item_id")
    _identifier(request["delivery_zone"], f"{where}.delivery_zone")
    _integer(request["quantity"], f"{where}.quantity", 1, 1_000_000)
    if not isinstance(request["currency"], str) or not CURRENCY_RE.fullmatch(request["currency"]):
        _fail(f"{where}.currency must be a three-letter uppercase code")
    if request["tax_basis"] not in ("net", "gross"):
        _fail(f"{where}.tax_basis must be net or gross")
    _integer(request["max_delivery_days"], f"{where}.max_delivery_days", 1, 1_000_000)
    _date(request["decision_date"], f"{where}.decision_date")
    quotes = request["quotes"]
    if not isinstance(quotes, list) or not 1 <= len(quotes) <= 15:
        _fail(f"{where}.quotes must contain 1 to 15 offers")
    for index, raw in enumerate(quotes):
        qwhere = f"{where}.quotes[{index}]"
        quote = _object(raw, QUOTE_KEYS, qwhere)
        for key in ("quote_id", "item_id", "delivery_zone"):
            _identifier(quote[key], f"{qwhere}.{key}")
        if not isinstance(quote["currency"], str) or not CURRENCY_RE.fullmatch(quote["currency"]):
            _fail(f"{qwhere}.currency must be a three-letter uppercase code")
        if quote["tax_basis"] not in ("net", "gross"):
            _fail(f"{qwhere}.tax_basis must be net or gross")
        for key in ("units_per_pack", "minimum_packs", "pack_increment"):
            _integer(quote[key], f"{qwhere}.{key}", 1, 1_000_000)
        _integer(quote["price_per_pack_minor"], f"{qwhere}.price_per_pack_minor", 0, 100_000_000)
        for key in ("shipping_minor", "other_fees_minor"):
            if quote[key] is not None:
                _integer(quote[key], f"{qwhere}.{key}", 0, 100_000_000)
        for key in ("available_packs", "delivery_days"):
            if quote[key] is not None:
                _integer(quote[key], f"{qwhere}.{key}", 1, 1_000_000)
        _date(quote["valid_through"], f"{qwhere}.valid_through", nullable=True)


def _verify_evidence(value: Any, where: str, compared: bool) -> None:
    evidence = _object(value, EVIDENCE_KEYS, where)
    if evidence["method"] != METHOD:
        _fail(f"{where}.method must be {METHOD}")
    _verify_request(evidence["input"], f"{where}.input")
    comparable = evidence["comparable"]
    excluded = evidence["excluded"]
    lowest = evidence["lowest_comparable_quote_ids"]
    if not isinstance(comparable, list) or not isinstance(excluded, list):
        _fail(f"{where}.comparable and excluded must be arrays")
    if not isinstance(lowest, list):
        _fail(f"{where}.lowest_comparable_quote_ids must be an array")
    offer_ids: set[str] = set()
    for index, raw in enumerate(comparable):
        offer = _object(
            raw,
            {"quote_id", "packs", "units", "extra_units", "goods_minor",
             "landed_total_minor", "delivery_days"},
            f"{where}.comparable[{index}]",
        )
        quote_id = _identifier(offer["quote_id"], f"{where}.comparable[{index}].quote_id")
        if quote_id in offer_ids:
            _fail(f"{where}.comparable contains duplicate quote_id {quote_id}")
        offer_ids.add(quote_id)
        for key in ("packs", "units", "delivery_days"):
            _integer(offer[key], f"{where}.comparable[{index}].{key}", 1, 1_000_000_000_000)
        _integer(offer["extra_units"], f"{where}.comparable[{index}].extra_units", 0, 999_999_999_999)
        for key in ("goods_minor", "landed_total_minor"):
            _integer(offer[key], f"{where}.comparable[{index}].{key}", 0, 100_000_200_000_000)
    for index, raw in enumerate(excluded):
        item = _object(raw, {"quote_id", "reasons"}, f"{where}.excluded[{index}]")
        _identifier(item["quote_id"], f"{where}.excluded[{index}].quote_id")
        reasons = item["reasons"]
        if not isinstance(reasons, list) or not reasons or any(not isinstance(x, str) or not x for x in reasons):
            _fail(f"{where}.excluded[{index}].reasons must be non-empty strings")
    if any(not isinstance(x, str) or not IDENTIFIER_RE.fullmatch(x) for x in lowest):
        _fail(f"{where}.lowest_comparable_quote_ids contains an invalid identifier")
    if len(set(lowest)) != len(lowest):
        _fail(f"{where}.lowest_comparable_quote_ids contains duplicates")
    if not set(lowest).issubset(offer_ids):
        _fail(f"{where}.lowest_comparable_quote_ids references a non-comparable offer")
    if compared and (not comparable or not lowest):
        _fail(f"{where} is marked compared but has no selected comparable offer")
    if not compared and (comparable or lowest):
        _fail(f"{where} is marked no_comparable_offers but selects an offer")


def verify_document(document: Any) -> dict[str, Any]:
    envelope = _object(document, {"receipt", "sha256"}, "envelope")
    receipt = _object(envelope["receipt"], {"schema", "rows"}, "receipt")
    if receipt["schema"] != CONTRACT:
        _fail(f"unsupported contract: {receipt['schema']!r}")
    rows = receipt["rows"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        _fail("receipt.rows must contain 1 to 100 rows")
    statuses: list[str] = []
    for index, raw in enumerate(rows):
        if not isinstance(raw, dict):
            _fail(f"receipt.rows[{index}] must be an object")
        status = raw.get("status")
        line = _integer(raw.get("line"), f"receipt.rows[{index}].line", 1, 100)
        if status in ("compared", "no_comparable_offers"):
            row = _object(raw, {"line", "status", "evidence", "sha256"}, f"row {line}")
            _verify_evidence(row["evidence"], f"row {line}.evidence", status == "compared")
            if row["sha256"] != canonical_digest(row["evidence"]):
                _fail(f"row {line} evidence SHA-256 mismatch")
        elif status == "invalid_request":
            row = _object(raw, {"line", "status", "issues"}, f"row {line}")
            issues = row["issues"]
            if not isinstance(issues, list) or not issues:
                _fail(f"row {line}.issues must be a non-empty array")
            for number, issue_raw in enumerate(issues):
                issue = _object(issue_raw, {"path", "kind"}, f"row {line}.issues[{number}]")
                path = issue["path"]
                if not isinstance(path, list) or any(
                    not (isinstance(part, str) or (isinstance(part, int) and not isinstance(part, bool) and part >= 0))
                    for part in path
                ):
                    _fail(f"row {line}.issues[{number}].path is invalid")
                if not isinstance(issue["kind"], str) or not issue["kind"]:
                    _fail(f"row {line}.issues[{number}].kind must be a non-empty string")
        elif status == "duplicate_quote_id":
            _object(raw, {"line", "status"}, f"row {line}")
        else:
            _fail(f"row {line} has unknown status {status!r}")
        statuses.append(status)
    expected_digest = canonical_digest(receipt)
    if not isinstance(envelope["sha256"], str) or not HASH_RE.fullmatch(envelope["sha256"]):
        _fail("envelope.sha256 must be a lowercase 64-character SHA-256 hex digest")
    if envelope["sha256"] != expected_digest:
        _fail("batch envelope SHA-256 mismatch")
    return {
        "valid": True,
        "contract": CONTRACT,
        "rows": len(rows),
        "statuses": statuses,
        "sha256": expected_digest,
        "integrity": "verified",
        "recalculation": "not_performed",
        "supplier_authentication": "not_provided",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path, help="path to a LEGION procurement batch receipt JSON file")
    args = parser.parse_args()
    try:
        with args.receipt.open("r", encoding="utf-8") as stream:
            document = json.load(stream, parse_constant=lambda value: _fail(f"invalid JSON constant {value}"))
        result = verify_document(document)
    except (OSError, json.JSONDecodeError, UnicodeError, ValueError) as exc:
        print(json.dumps({"valid": False, "error": str(exc)}, ensure_ascii=True))
        return 1
    print(json.dumps(result, ensure_ascii=True, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
