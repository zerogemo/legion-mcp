"""Lossless Git storage for large ledger files.

Small files stay unchanged. For example, restore a snapshot from the
repository root with:
python3 -m signal_mine.partitions _ledger/signal-data/snapshots/registry_latest.json
"""
from __future__ import annotations

import gzip
import hashlib
import json
import sys
import tempfile
from pathlib import Path

LIMIT = 48 * 1024 * 1024
BLOCK = 32 * 1024 * 1024


def parts(path: Path) -> Path:
    return path.with_name(path.name + ".parts")


def _copy_verified(folder: Path, output=None) -> None:
    meta = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    digest = hashlib.sha256()
    size = 0
    if meta["version"] != 1 or meta["count"] < 1:
        raise ValueError(f"Invalid manifest: {folder}")
    for i in range(meta["count"]):
        with gzip.open(folder / f"{i:06d}.gz", "rb") as stream:
            while chunk := stream.read(1024 * 1024):
                size += len(chunk)
                digest.update(chunk)
                if output is not None:
                    output.write(chunk)
    if size != meta["bytes"] or digest.hexdigest() != meta["sha256"]:
        raise ValueError(f"Failed integrity check: {folder}")


def _remove_parts(folder: Path) -> None:
    # Never recursively remove unrecognised contents.
    manifest = folder / "manifest.json"
    meta = json.loads(manifest.read_text(encoding="utf-8"))
    blocks = {folder / f"{i:06d}.gz" for i in range(meta["count"])}
    if meta["version"] != 1 or set(folder.iterdir()) != blocks | {manifest}:
        raise ValueError(f"Unexpected partition layout: {folder}")
    for block in blocks:
        block.unlink()
    manifest.unlink()
    folder.rmdir()


def restore(path: Path, *, keep_parts: bool = False) -> None:
    folder = parts(path)
    if path.exists():
        raise FileExistsError(path)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        target = Path(tmp) / "restored"
        with target.open("wb") as out:
            _copy_verified(folder, out)
        target.replace(path)
    # The checked-out copy is now plain. The next pack recreates the parts.
    if not keep_parts:
        _remove_parts(folder)


def prepare(ledger: Path, day: str) -> None:
    # Only state and today's append targets are read by the next run.
    # Snapshots are regenerated, and historical partitions remain untouched.
    for folder in list(ledger.rglob("*.parts")):
        path = folder.with_suffix("")
        if path.parent == ledger / "state" or path.name == day + ".jsonl":
            restore(path)


def pack(path: Path) -> None:
    folder = parts(path)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        stage = Path(tmp) / "parts"
        stage.mkdir()
        digest = hashlib.sha256()
        count = size = 0
        with path.open("rb") as source:
            while chunk := source.read(BLOCK):
                digest.update(chunk)
                size += len(chunk)
                blob = gzip.compress(chunk, compresslevel=3, mtime=0)
                if len(blob) > LIMIT:
                    raise ValueError("Compressed block exceeds storage limit")
                (stage / f"{count:06d}.gz").write_bytes(blob)
                count += 1
        meta = dict(version=1, count=count, bytes=size, sha256=digest.hexdigest())
        (stage / "manifest.json").write_text(json.dumps(meta) + "\n", encoding="utf-8")
        _copy_verified(stage)
        if folder.exists():
            _remove_parts(folder)
        stage.replace(folder)
        path.unlink()


def finish(ledger: Path) -> None:
    for path in list(ledger.rglob("*")):
        if path.suffix not in (".json", ".jsonl") or path.parent.name.endswith(".parts"):
            continue
        if path.stat().st_size > LIMIT:
            pack(path)
        elif parts(path).exists():
            # A regenerated snapshot has shrunk back to plain JSON.
            _remove_parts(parts(path))
    for path in ledger.rglob("*"):
        if path.is_file() and path.stat().st_size > LIMIT:
            raise ValueError(f"Ledger file too large for commit: {path}")


if __name__ == "__main__":
    restore(Path(sys.argv[1]), keep_parts=True)
