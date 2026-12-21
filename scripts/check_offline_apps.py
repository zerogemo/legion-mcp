#!/usr/bin/env python3
"""Reject runtime CDN dependencies from local-first LEGION browser apps."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_DIRS = (
    ROOT / "apps" / "purchase-desk",
    ROOT / "apps" / "kitchen-margin-watch",
    ROOT / "apps" / "kitchen-demand-planner",
)
RUNTIME_SUFFIXES = {".html", ".js", ".mjs", ".css"}
EXTERNAL_CDN = re.compile(r"https?://(?:cdn\.|unpkg\.com|jsdelivr\.net)", re.IGNORECASE)


def main() -> None:
    failures: list[str] = []
    checked = 0
    for app_dir in APP_DIRS:
        if not app_dir.is_dir():
            failures.append(f"missing application directory: {app_dir.relative_to(ROOT)}")
            continue
        for path in sorted(app_dir.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in RUNTIME_SUFFIXES:
                continue
            checked += 1
            try:
                content = path.read_text(encoding="utf-8")
            except UnicodeDecodeError:
                failures.append(f"runtime asset is not UTF-8: {path.relative_to(ROOT)}")
                continue
            for line_number, line in enumerate(content.splitlines(), start=1):
                if EXTERNAL_CDN.search(line):
                    failures.append(f"{path.relative_to(ROOT)}:{line_number}: external CDN reference")
    if failures:
        print("\n".join(failures), file=sys.stderr)
        raise SystemExit(1)
    print(f"PASS: checked {checked} runtime assets; no external CDN references.")


if __name__ == "__main__":
    main()
