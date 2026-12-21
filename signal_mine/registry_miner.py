from __future__ import annotations

import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .http import request_json, with_query
from .io import append_jsonl, day_path, fingerprint, read_json, write_json

REGISTRY_BASE = "https://registry.modelcontextprotocol.io"
REGISTRY_PATH = "/v0.1/servers"
REGISTRY_KEY = "io.modelcontextprotocol.registry/official"
PAGE_LIMIT = 500
OVERLAP_SECONDS = 300
MAX_PAGES = 10000


def official_meta(record: dict[str, Any]) -> dict[str, Any]:
    meta = record.get("_meta") or {}
    official = meta.get(REGISTRY_KEY) if isinstance(meta, dict) else None
    return official if isinstance(official, dict) else {}


def record_key(record: dict[str, Any]) -> str:
    server = record.get("server") or {}
    return f"{server.get('name', 'unknown')}::{server.get('version', 'unknown')}"


def record_source_url(record: dict[str, Any]) -> str:
    server = record.get("server") or {}
    name = urllib.parse.quote(str(server.get("name", "")), safe="")
    version = urllib.parse.quote(str(server.get("version", "")), safe="")
    return f"{REGISTRY_BASE}{REGISTRY_PATH}/{name}/versions/{version}"


def _parse_checkpoint(value: str | None) -> datetime | None:
    if not value:
        return None
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


class RegistryMiner:
    """Incrementally harvest the official, read-only MCP Registry."""

    def __init__(self, ledger: Path, observed_at: datetime):
        self.ledger = ledger
        self.observed_at = observed_at.astimezone(timezone.utc)
        self.day = self.observed_at.strftime("%Y-%m-%d")
        self.state_dir = ledger / "state"
        self.entities_path = self.state_dir / "registry_entities.json"
        self.checkpoint_path = self.state_dir / "registry_checkpoint.json"

    def run(self) -> dict[str, Any]:
        previous_entities: dict[str, dict[str, Any]] = read_json(self.entities_path, {})
        checkpoint = read_json(self.checkpoint_path, {})
        previous_checkpoint = _parse_checkpoint(checkpoint.get("updated_since"))
        incremental_since = None
        if previous_checkpoint:
            incremental_since = previous_checkpoint - timedelta(seconds=OVERLAP_SECONDS)

        # The checkpoint value is kept constant across every page. It only
        # advances once every cursor page has been fetched and applied.
        collected: dict[str, dict[str, Any]] = {}
        cursor: str | None = None
        seen_cursors: set[str] = set()
        page_count = 0
        while True:
            params = {"limit": str(PAGE_LIMIT), "include_deleted": "true"}
            if incremental_since:
                params["updated_since"] = incremental_since.isoformat(timespec="milliseconds").replace("+00:00", "Z")
            if cursor:
                params["cursor"] = cursor
            url = with_query(REGISTRY_BASE + REGISTRY_PATH, params)
            response = request_json(url, timeout=30)
            rows = response.get("servers")
            if not isinstance(rows, list):
                raise RuntimeError("Registry response lacks a servers array")
            page_count += 1
            if page_count > MAX_PAGES:
                raise RuntimeError("Registry pagination exceeded the safety page limit")
            for row in rows:
                if not isinstance(row, dict) or not isinstance(row.get("server"), dict):
                    continue
                key = record_key(row)
                collected[key] = row
            metadata = response.get("metadata") or {}
            next_cursor = metadata.get("nextCursor") if isinstance(metadata, dict) else None
            if not next_cursor:
                break
            next_cursor = str(next_cursor)
            if next_cursor in seen_cursors:
                raise RuntimeError("Registry returned a repeated pagination cursor")
            seen_cursors.add(next_cursor)
            cursor = next_cursor

        # Merge the incremental response into the full local index. On the
        # first run this is a complete registry snapshot.
        merged = dict(previous_entities)
        previous_by_name: dict[str, set[str]] = {}
        for old in previous_entities.values():
            server = old.get("server") or {}
            name, version = server.get("name"), server.get("version")
            if name and version:
                previous_by_name.setdefault(str(name), set()).add(str(version))

        events: list[dict[str, Any]] = []
        changed_repositories: set[str] = set()
        for key, record in collected.items():
            server = record.get("server") or {}
            name = str(server.get("name", "unknown"))
            version = str(server.get("version", "unknown"))
            official = official_meta(record)
            status = str(official.get("status", "unknown"))
            digest = fingerprint(record)
            old = previous_entities.get(key)
            old_official = official_meta(old) if old else {}
            old_status = str(old_official.get("status", "unknown")) if old else None
            old_digest = fingerprint(old) if old else None

            if old is None:
                existing_versions = previous_by_name.get(name, set())
                kind = "new_version" if existing_versions else "new_server"
            elif old_status != status:
                kind = "status_changed"
            elif old_digest != digest:
                kind = "metadata_changed"
            else:
                kind = None

            merged[key] = record
            repo_url = _repository_url(server)
            if repo_url:
                changed_repositories.add(repo_url)

            if kind:
                events.append({
                    "event_id": fingerprint({"key": key, "kind": kind, "digest": digest}),
                    "observed_at": self.observed_at.isoformat(),
                    "kind": kind,
                    "server_name": name,
                    "version": version,
                    "status_before": old_status,
                    "status_after": status,
                    "published_at": official.get("publishedAt"),
                    "status_changed_at": official.get("statusChangedAt"),
                    "registry_updated_at": official.get("updatedAt"),
                    "content_sha256": digest,
                    "source_url": record_source_url(record),
                    "repository_url": repo_url,
                })

        # A completed empty incremental poll is valid and advances the
        # checkpoint; failed requests raise before this point and never do.
        write_json(self.entities_path, merged)
        next_checkpoint = self.observed_at.isoformat(timespec="seconds").replace("+00:00", "Z")
        write_json(self.checkpoint_path, {
            "updated_since": next_checkpoint,
            "completed_at": next_checkpoint,
            "mode": "full" if previous_checkpoint is None else "incremental",
            "pages": page_count,
            "records_received": len(collected),
            "source": REGISTRY_BASE + REGISTRY_PATH,
            "overlap_seconds": OVERLAP_SECONDS,
        })

        append_jsonl(day_path(self.ledger, "events/registry", self.day), events)
        registry_snapshot = {
            "schema_version": "1.0.0",
            "generated_at": next_checkpoint,
            "source": REGISTRY_BASE + REGISTRY_PATH,
            "sync_mode": "full" if previous_checkpoint is None else "incremental",
            "records_total": len(merged),
            "records_changed_this_run": len(collected),
            "servers": sorted(merged.values(), key=lambda item: (
                (item.get("server") or {}).get("name", ""),
                (item.get("server") or {}).get("version", ""),
            )),
        }
        write_json(self.ledger / "snapshots" / "registry_latest.json", registry_snapshot)

        status_counts: dict[str, int] = {}
        for item in merged.values():
            status = str(official_meta(item).get("status", "unknown"))
            status_counts[status] = status_counts.get(status, 0) + 1

        return {
            "mode": registry_snapshot["sync_mode"],
            "pages": page_count,
            "records_total": len(merged),
            "records_received": len(collected),
            "events": len(events),
            "repository_urls_changed": sorted(changed_repositories),
            "status_counts": status_counts,
            "checkpoint": next_checkpoint,
        }


def _repository_url(server: dict[str, Any]) -> str | None:
    value = server.get("repository")
    if isinstance(value, dict):
        value = value.get("url") or value.get("uri")
    if isinstance(value, str) and value.startswith(("https://github.com/", "http://github.com/")):
        return value.rstrip("/")
    return None
