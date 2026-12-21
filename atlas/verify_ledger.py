from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from atlas.analyze import read_jsonl
from atlas.schema import canonical_json, sha256_hex


def verify(root: Path) -> dict:
    ledger_path = root / "ledger.jsonl"
    if not ledger_path.exists():
        raise FileNotFoundError(ledger_path)
    previous = None
    count = 0
    with ledger_path.open("r", encoding="utf-8") as stream:
        for number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            entry = json.loads(line)
            if entry.get("previous_entry_sha256") != previous:
                raise ValueError(f"Broken hash chain at ledger line {number}")
            claimed = entry.get("entry_sha256")
            unsigned = {key: value for key, value in entry.items() if key != "entry_sha256"}
            if claimed != sha256_hex(canonical_json(unsigned)):
                raise ValueError(f"Invalid entry hash at ledger line {number}")

            run_dirs = list((root / "runs").glob(f"**/*-{entry['run_id']}"))
            if not run_dirs:
                raise ValueError(f"Missing payload directory for ledger line {number}")
            run_dir = run_dirs[-1]
            manifest = json.loads((run_dir / "manifest.json").read_text(encoding="utf-8"))
            manifest_sha = manifest.pop("manifest_sha256", None)
            if manifest_sha != entry["manifest_sha256"] or sha256_hex(canonical_json(manifest)) != manifest_sha:
                raise ValueError(f"Invalid manifest hash for ledger line {number}")
            for rel, info in manifest["files"].items():
                file_path = run_dir / rel
                if not file_path.is_file():
                    raise ValueError(f"Missing payload file for ledger line {number}: {rel}")
                digest = hashlib.sha256(file_path.read_bytes()).hexdigest()
                if digest != info["sha256"]:
                    raise ValueError(f"Payload hash mismatch for ledger line {number}: {rel}")
            previous = claimed
            count += 1
    return {"valid": True, "runs": count, "ledger_head": previous}


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify the ATLAS append-only SHA-256 ledger.")
    parser.add_argument("--root", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(verify(args.root), indent=2))


if __name__ == "__main__":
    main()
