from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from datetime import datetime
from pathlib import Path

from atlas.analyze import analyze, read_jsonl
from atlas.schema import canonical_json, sha256_hex


def file_hash(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def append_line(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("ab") as stream:
        stream.write(canonical_json(value) + b"\n")


def integrate(run_dir: Path, ledger_root: Path, run_id: str) -> Path:
    summary = json.loads((run_dir / "summary.json").read_text(encoding="utf-8"))
    collected_at = summary["collected_at"]
    timestamp = datetime.fromisoformat(collected_at.replace("Z", "+00:00"))
    day = timestamp.strftime("%Y-%m-%d")
    time_slug = timestamp.strftime("%H%M%S")
    safe_run_id = "".join(ch for ch in str(run_id) if ch.isalnum() or ch in "-_")[:40] or "manual"
    destination = ledger_root / "runs" / day / f"{time_slug}-{safe_run_id}"
    if destination.exists():
        raise FileExistsError(f"Immutable run folder already exists: {destination}")

    history_root = ledger_root / "runs"
    current = read_jsonl(run_dir / "observations.jsonl")
    insights = analyze(current, history_root)
    (run_dir / "market_signals.json").write_text(json.dumps(insights, indent=2) + "\n", encoding="utf-8")

    files = {}
    for path in sorted(run_dir.rglob("*")):
        if path.is_file():
            rel = str(path.relative_to(run_dir))
            files[rel] = {"sha256": file_hash(path), "size_bytes": path.stat().st_size}

    ledger_path = ledger_root / "ledger.jsonl"
    previous_entry_sha = None
    if ledger_path.exists():
        previous_rows = read_jsonl(ledger_path)
        if previous_rows:
            previous_entry_sha = previous_rows[-1]["entry_sha256"]

    manifest = {
        "schema": "atlas.run-manifest.v1",
        "run_id": safe_run_id,
        "collected_at": collected_at,
        "agents_total": summary["agents_total"],
        "agents_succeeded": summary["agents_succeeded"],
        "agents_failed": summary["agents_failed"],
        "observations": summary["observations"],
        "providers": summary["providers"],
        "previous_entry_sha256": previous_entry_sha,
        "files": files,
    }
    manifest_sha = sha256_hex(canonical_json(manifest))
    manifest["manifest_sha256"] = manifest_sha
    (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    shutil.copytree(run_dir, destination)
    entry = {
        "schema": "atlas.ledger-entry.v1",
        "collected_at": collected_at,
        "run_id": safe_run_id,
        "manifest_sha256": manifest_sha,
        "previous_entry_sha256": previous_entry_sha,
    }
    entry["entry_sha256"] = sha256_hex(canonical_json(entry))
    append_line(ledger_path, entry)
    return destination


def main() -> None:
    parser = argparse.ArgumentParser(description="Append an ATLAS run to its hash-chained data branch.")
    parser.add_argument("--run-dir", type=Path, required=True)
    parser.add_argument("--ledger-root", type=Path, required=True)
    parser.add_argument("--run-id", default="manual")
    args = parser.parse_args()
    path = integrate(args.run_dir, args.ledger_root, args.run_id)
    print(f"Committed dataset run payload at {path}")


if __name__ == "__main__":
    main()
