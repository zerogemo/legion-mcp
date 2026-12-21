from __future__ import annotations

import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .http import FetchError, request_json
from .io import append_jsonl, day_path, fingerprint, read_json, write_json

NPM_DOWNLOADS = "https://api.npmjs.org/downloads/range/last-month"
NPM_REGISTRY = "https://registry.npmjs.org"
MAX_WORKERS = 8


def collect_npm_names(entities: dict[str, dict[str, Any]]) -> list[str]:
    names: set[str] = set()
    for item in entities.values():
        server = item.get("server") or {}
        for package in server.get("packages") or []:
            if not isinstance(package, dict):
                continue
            if str(package.get("registryType", "")).lower() != "npm":
                continue
            name = package.get("identifier")
            if isinstance(name, str) and name.strip():
                names.add(name.strip())
    return sorted(names)


def _npm_record(name: str, observed_at: str) -> dict[str, Any]:
    escaped = urllib.parse.quote(name, safe="@/")
    download_url = f"{NPM_DOWNLOADS}/{escaped}"
    registry_url = f"{NPM_REGISTRY}/{escaped}/latest"
    downloads_payload = request_json(download_url, timeout=20)
    rows = downloads_payload.get("downloads")
    if not isinstance(rows, list):
        raise RuntimeError("npm downloads API response lacks a downloads array")
    daily = [
        {"day": str(row.get("day")), "downloads": int(row.get("downloads") or 0)}
        for row in rows
        if isinstance(row, dict) and row.get("day")
    ]
    daily.sort(key=lambda row: row["day"])
    last_7 = sum(row["downloads"] for row in daily[-7:])
    last_30 = sum(row["downloads"] for row in daily)

    # The /latest endpoint provides only the current package manifest,
    # avoiding a download of the complete version history.
    metadata: dict[str, Any] = {}
    metadata_error = None
    try:
        payload = request_json(registry_url, timeout=20)
        repository = payload.get("repository")
        if isinstance(repository, dict):
            repository = repository.get("url")
        if isinstance(repository, str):
            repository = repository.removeprefix("git+").removesuffix(".git")
        metadata = {
            "latest_version": payload.get("version"),
            "license": payload.get("license") if isinstance(payload.get("license"), str) else None,
            "repository_url": repository,
            "deprecated": payload.get("deprecated") or None,
            "description": str(payload.get("description") or "")[:300],
        }
    except FetchError as exc:
        metadata_error = {"status": exc.status, "error_type": type(exc).__name__}

    record = {
        "observed_at": observed_at,
        "source": "npm-downloads-and-registry",
        "source_urls": [download_url, registry_url],
        "package_name": name,
        "downloads_start": downloads_payload.get("start"),
        "downloads_end": downloads_payload.get("end"),
        "downloads_last_7_days": last_7,
        "downloads_last_30_days": last_30,
        "downloads_daily": daily,
        **metadata,
        "metadata_error": metadata_error,
    }
    record["content_sha256"] = fingerprint({
        key: value for key, value in record.items() if key != "observed_at"
    })
    return record


class NpmPulseMiner:
    """Collect package-level adoption and current metadata from npm public APIs."""

    def __init__(
        self,
        ledger: Path,
        observed_at: datetime,
        *,
        budget: int = 500,
        workers: int = MAX_WORKERS,
    ):
        self.ledger = ledger
        self.observed_at = observed_at.astimezone(timezone.utc)
        self.day = self.observed_at.strftime("%Y-%m-%d")
        self.budget = budget
        self.workers = max(1, min(workers, MAX_WORKERS))
        self.latest_path = ledger / "state" / "npm_latest.json"

    def run(self, entities: dict[str, dict[str, Any]]) -> dict[str, Any]:
        names = collect_npm_names(entities)
        previous: dict[str, dict[str, Any]] = read_json(self.latest_path, {})
        cohort = self._cohort(names)
        observed_at = self.observed_at.isoformat()
        records: list[dict[str, Any]] = []
        errors: list[dict[str, Any]] = []

        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            future_map = {
                pool.submit(_npm_record, name, observed_at): name
                for name in cohort
            }
            for future in as_completed(future_map):
                name = future_map[future]
                try:
                    record = future.result()
                except FetchError as exc:
                    errors.append({
                        "observed_at": observed_at,
                        "package_name": name,
                        "status": exc.status,
                        "error_type": type(exc).__name__,
                        "source": "npm-public-api",
                    })
                    continue
                except Exception as exc:
                    errors.append({
                        "observed_at": observed_at,
                        "package_name": name,
                        "status": None,
                        "error_type": type(exc).__name__,
                        "source": "npm-public-api",
                    })
                    continue
                old = previous.get(name)
                record["previous_sample_at"] = old.get("observed_at") if old else None
                record["downloads_30d_delta"] = (
                    record["downloads_last_30_days"] - int(old.get("downloads_last_30_days") or 0)
                    if old else None
                )
                records.append(record)

        latest = dict(previous)
        events: list[dict[str, Any]] = []
        changed_repository_urls: set[str] = set()
        for record in records:
            name = record["package_name"]
            old = previous.get(name)
            latest[name] = record
            if not old:
                kind = "npm_package_first_observed"
            elif old.get("latest_version") != record.get("latest_version"):
                kind = "npm_package_version_changed"
            elif old.get("license") != record.get("license"):
                kind = "npm_package_license_changed"
            elif record.get("downloads_30d_delta") not in (None, 0):
                kind = "npm_adoption_changed"
            else:
                kind = None
            if kind:
                repository_url = record.get("repository_url")
                if repository_url and kind in ("npm_package_first_observed", "npm_package_version_changed", "npm_package_license_changed"):
                    changed_repository_urls.add(str(repository_url))
                events.append({
                    "observed_at": observed_at,
                    "kind": kind,
                    "package_name": name,
                    "downloads_last_30_days": record["downloads_last_30_days"],
                    "downloads_30d_delta": record.get("downloads_30d_delta"),
                    "latest_version_before": old.get("latest_version") if old else None,
                    "latest_version_after": record.get("latest_version"),
                    "license_before": old.get("license") if old else None,
                    "license_after": record.get("license"),
                    "source_urls": record["source_urls"],
                    "content_sha256": record["content_sha256"],
                })

        records.sort(key=lambda item: item["package_name"])
        errors.sort(key=lambda item: item["package_name"])
        append_jsonl(day_path(self.ledger, "observations/npm", self.day), records)
        if errors:
            append_jsonl(day_path(self.ledger, "errors/npm", self.day), errors)
        if events:
            append_jsonl(day_path(self.ledger, "events/npm", self.day), events)
        write_json(self.latest_path, latest)
        return {
            "package_candidates": len(names),
            "selected_today": len(cohort),
            "observations": len(records),
            "errors": len(errors),
            "events": len(events),
            "repository_urls_changed": sorted(changed_repository_urls),
        }

    def _cohort(self, names: list[str]) -> list[str]:
        if self.budget <= 0 or len(names) <= self.budget:
            return names
        start = (self.observed_at.date().toordinal() * self.budget) % len(names)
        return [names[(start + index) % len(names)] for index in range(self.budget)]
