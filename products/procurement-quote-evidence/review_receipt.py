#!/usr/bin/env python3
"""Verify a LEGION v1 batch against the original request and route it for review."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

MAX_FILE = 2 * 1024 * 1024
MAX_LINE_LIMIT = 100_000_000_000_000


def bounded_read(path):
    with path.open("rb") as stream:
        raw = stream.read(MAX_FILE + 1)
    if len(raw) > MAX_FILE:
        raise ValueError("input exceeds kit file limit")
    return raw


def verify(kit, receipt, request):
    # The caller selects an installed, trusted CLI. Freeze both inputs so the
    # decision reads exactly the same bytes as that CLI, even if a worker retries.
    with tempfile.TemporaryDirectory(prefix="legion-review-") as work:
        base = Path(work)
        received = base / "receipt.json"
        original = base / "request.json"
        received.write_bytes(receipt)
        original.write_bytes(request)
        run = subprocess.run(
            [sys.executable, str(kit), "verify", str(received), "--request", str(original)],
            capture_output=True, timeout=30, check=False,
        )
    verified = json.loads(run.stdout)
    expected = {"valid", "integrity_valid", "matches_recalculation"}
    if (run.returncode not in (0, 2) or not isinstance(verified, dict)
            or set(verified) != expected or any(type(v) is not bool for v in verified.values())):
        raise ValueError("unexpected verifier response")
    if run.returncode != 0 or not all(verified.values()):
        return None
    return json.loads(receipt)


def route(receipt, currency, max_landed):
    rows = []
    for row in receipt["receipt"]["rows"]:
        reasons = []
        winners = []
        total = None
        row_currency = None
        status = row["status"]
        if status != "compared":
            reasons.append(status)
        else:
            evidence = row["evidence"]
            winners = evidence["lowest_comparable_quote_ids"]
            row_currency = evidence["input"]["currency"]
            total = evidence["comparable"][0]["landed_total_minor"]
            if len(winners) != 1:
                reasons.append("multiple_lowest_quotes")
            if currency is not None:
                if currency != row_currency:
                    reasons.append("currency_mismatch")
                elif total > max_landed:
                    reasons.append("line_limit_exceeded")
        rows.append({
            "line": row["line"], "comparison_status": status, "reasons": reasons,
            "lowest_comparable_quote_ids": winners, "lowest_landed_total_minor": total,
            "currency": row_currency,
        })
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kit", required=True, type=Path, help="trusted installed procurement.py")
    parser.add_argument("--request", required=True, type=Path, help="trusted original JSON request")
    parser.add_argument("--receipt", required=True, type=Path)
    parser.add_argument("--currency")
    parser.add_argument("--max-line-minor", type=int)
    args = parser.parse_args()
    if (args.currency is None) != (args.max_line_minor is None):
        parser.error("--currency and --max-line-minor must be supplied together")
    if args.currency is not None and (
        not re.fullmatch(r"[A-Z]{3}", args.currency) or not 0 <= args.max_line_minor <= MAX_LINE_LIMIT
    ):
        parser.error("use an uppercase three-letter currency and a nonnegative integer limit")
    try:
        receipt = bounded_read(args.receipt)
        request = bounded_read(args.request)
        verified = verify(args.kit.resolve(strict=True), receipt, request)
        if verified is None:
            print(json.dumps({"decision": "INVALID_EVIDENCE", "reason": "verification_failed"}))
            return 20
        rows = route(verified, args.currency, args.max_line_minor)
    except (OSError, ValueError, TypeError, KeyError, IndexError, subprocess.SubprocessError) as error:
        print(json.dumps({"decision": "INVALID_EVIDENCE", "reason": type(error).__name__}))
        return 20

    held = sum(bool(row["reasons"]) for row in rows)
    print(json.dumps({
        "schema": "legion-procurement-review/1",
        "decision": "HOLD_FOR_REVIEW" if held else "READY_FOR_HUMAN_REVIEW",
        "comparison_receipt_sha256": verified["sha256"],
        "original_request_file_sha256": hashlib.sha256(request).hexdigest(),
        "verification": "MATCHES_RECALCULATION_WITH_SUPPLIED_ORIGINAL",
        "policy": {"currency": args.currency, "max_line_minor": args.max_line_minor},
        "line_count": len(rows),
        "status_counts": dict(sorted(Counter(row["comparison_status"] for row in rows).items())),
        "held_line_count": held,
        "rows": rows,
    }, indent=2))
    return 10 if held else 0


if __name__ == "__main__":
    raise SystemExit(main())
