#!/usr/bin/env python3
"""Reject runtime CDN dependencies from local-first LEGION browser apps."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path.cwd()
RUNTIME_FILES = (
    "apps/purchase-desk/index.html",
    "apps/purchase-desk/engine.mjs",
    "apps/purchase-desk/csv.mjs",
    "apps/purchase-desk/sw.js",
    "apps/kitchen-margin-watch/index.html",
    "apps/kitchen-margin-watch/engine.mjs",
    "apps/kitchen-margin-watch/recipe-csv.mjs",
    "apps/kitchen-margin-watch/sw.js",
    "apps/kitchen-demand-planner/index.html",
    "apps/kitchen-demand-planner/engine.mjs",
    "apps/kitchen-demand-planner/csv.mjs",
    "apps/kitchen-demand-planner/sw.js",
)
EXTERNAL_CDN = re.compile(r"https?://(?:cdn\.|unpkg\.com|jsdelivr\.net)", re.IGNORECASE)


def main() -> None:
    failures: list[str] = []
    checked = 0
    for relative in RUNTIME_FILES:
        path = ROOT / relative
        if not path.is_file():
            failures.append(f"missing runtime asset: {relative}")
            continue
        checked += 1
        try:
            content = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as exc:
            failures.append(f"cannot read {relative}: {exc}")
            continue
        for line_number, line in enumerate(content.splitlines(), start=1):
            if EXTERNAL_CDN.search(line):
                failures.append(f"{relative}:{line_number}: external CDN reference")
    if checked != len(RUNTIME_FILES):
        failures.append(f"expected {len(RUNTIME_FILES)} runtime assets, checked {checked}")
    if failures:
        print("\n".join(failures), file=sys.stderr)
        raise SystemExit(1)
    print(f"PASS: checked {checked} explicit runtime assets; no external CDN references.")


if __name__ == "__main__":
    main()
