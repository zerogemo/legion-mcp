from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .io import write_json
from .registry_miner import REGISTRY_KEY, record_source_url


def _official(record: dict[str, Any]) -> dict[str, Any]:
    meta = record.get("_meta") or {}
    official = meta.get(REGISTRY_KEY) if isinstance(meta, dict) else None
    return official if isinstance(official, dict) else {}


def _repo_url(server: dict[str, Any]) -> str | None:
    value = server.get("repository")
    if isinstance(value, dict):
        value = value.get("url") or value.get("uri")
    if isinstance(value, str) and value.startswith(("https://github.com/", "http://github.com/")):
        return value.rstrip("/")
    return None


def _days_since(timestamp: str | None, now: datetime) -> float | None:
    if not timestamp:
        return None
    try:
        value = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return round(max(0.0, (now - value.astimezone(timezone.utc)).total_seconds() / 86400), 1)
    except ValueError:
        return None


def latest_versions(entities: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[str, list[dict[str, Any]]] = {}
    for record in entities.values():
        server = record.get("server") or {}
        name = server.get("name")
        if name:
            grouped.setdefault(str(name), []).append(record)

    selected = []
    for _, records in grouped.items():
        records.sort(key=lambda item: (
            bool(_official(item).get("isLatest")),
            str(_official(item).get("publishedAt") or ""),
            str((item.get("server") or {}).get("version") or ""),
        ))
        selected.append(records[-1])
    return selected


def build_market_snapshot(
    ledger: Path,
    observed_at: datetime,
) -> dict[str, Any]:
    entities: dict[str, dict[str, Any]] = _read(ledger / "state" / "registry_entities.json", {})
    repos: dict[str, dict[str, Any]] = _read(ledger / "state" / "github_latest.json", {})
    osv: dict[str, dict[str, Any]] = _read(ledger / "state" / "osv_latest.json", {})
    npm: dict[str, dict[str, Any]] = _read(ledger / "state" / "npm_latest.json", {})
    now = observed_at.astimezone(timezone.utc)

    current_servers = latest_versions(entities)
    server_rows = []
    status_counts: dict[str, int] = {}
    unique_packages: set[str] = set()
    for record in current_servers:
        server = record.get("server") or {}
        official = _official(record)
        status = str(official.get("status", "unknown"))
        status_counts[status] = status_counts.get(status, 0) + 1
        repository_url = _repo_url(server)
        repo = repos.get(repository_url or "")
        packages = []
        npm_names: set[str] = set()
        vuln_ids: set[str] = set()
        for package in server.get("packages") or []:
            if not isinstance(package, dict):
                continue
            registry_type = str(package.get("registryType", "")).lower()
            name, version = package.get("identifier"), package.get("version")
            if not name or not version:
                continue
            package_key = f"{registry_type}::{name}::{version}"
            packages.append(package_key)
            unique_packages.add(package_key)
            if registry_type == "npm":
                npm_names.add(str(name))
            osv_record = osv.get(package_key)
            if osv_record:
                vuln_ids.update(osv_record.get("vulnerability_ids") or [])

        npm_records = [npm[name] for name in sorted(npm_names) if name in npm]
        npm_downloads_7d = sum(int(item.get("downloads_last_7_days") or 0) for item in npm_records)
        npm_downloads_30d = sum(int(item.get("downloads_last_30_days") or 0) for item in npm_records)
        npm_license_values = sorted({str(item.get("license")) for item in npm_records if item.get("license")})
        npm_deprecated = [item["package_name"] for item in npm_records if item.get("deprecated")]
        pushed_age = _days_since(repo.get("pushed_at") if repo else None, now)
        flags = []
        if status != "active":
            flags.append("registry_status_" + status)
        if repository_url and not repo:
            flags.append("repository_metrics_unknown")
        if repo and repo.get("archived"):
            flags.append("repository_archived")
        if repo and repo.get("disabled"):
            flags.append("repository_disabled")
        if repo and not repo.get("license_spdx_id"):
            flags.append("license_not_detected")
        if pushed_age is not None and pushed_age > 180:
            flags.append("repository_inactive_over_180d")
        if vuln_ids:
            flags.append("known_osv_vulnerability")
        if npm_deprecated:
            flags.append("npm_package_deprecated")

        server_rows.append({
            "name": server.get("name"),
            "title": server.get("title"),
            "description": str(server.get("description") or "")[:500],
            "version": server.get("version"),
            "registry_status": status,
            "is_latest": bool(official.get("isLatest")),
            "published_at": official.get("publishedAt"),
            "registry_updated_at": official.get("updatedAt"),
            "repository_url": repository_url,
            "website_url": server.get("websiteUrl"),
            "package_count": len(packages),
            "packages": sorted(packages),
            "npm_package_names": sorted(npm_names),
            "npm_downloads_last_7_days": npm_downloads_7d if npm_records else None,
            "npm_downloads_last_30_days": npm_downloads_30d if npm_records else None,
            "npm_license_metadata": npm_license_values,
            "npm_deprecated_packages": sorted(npm_deprecated),
            "stargazers": repo.get("stargazers_count") if repo else None,
            "forks": repo.get("forks_count") if repo else None,
            "stars_delta_since_last_sample": repo.get("star_delta_since_last_sample") if repo else None,
            "star_sample_interval_days": repo.get("days_since_previous_sample") if repo else None,
            "last_push_at": repo.get("pushed_at") if repo else None,
            "last_push_age_days": pushed_age,
            "license_spdx_id": repo.get("license_spdx_id") if repo else None,
            "language": repo.get("language") if repo else None,
            "archived": repo.get("archived") if repo else None,
            "vulnerability_ids": sorted(vuln_ids),
            "risk_flags": sorted(set(flags)),
            "registry_source_url": record_source_url(record),
            "github_source_url": repo.get("source_url") if repo else None,
        })

    adoption = [row for row in server_rows if row["stargazers"] is not None]
    adoption.sort(key=lambda row: (row["stargazers"] or 0, row["forks"] or 0), reverse=True)

    rising = []
    for row in server_rows:
        delta, interval = row["stars_delta_since_last_sample"], row["star_sample_interval_days"]
        if isinstance(delta, int) and delta > 0 and interval and interval > 0:
            rising.append({
                "name": row["name"],
                "repository_url": row["repository_url"],
                "stars": row["stargazers"],
                "star_delta": delta,
                "sample_interval_days": interval,
                "stars_per_day": round(delta / interval, 3),
                "last_push_age_days": row["last_push_age_days"],
                "license_spdx_id": row["license_spdx_id"],
            })
    rising.sort(key=lambda row: (row["stars_per_day"], row["star_delta"]), reverse=True)

    maintenance_watch = [
        row for row in server_rows
        if row["risk_flags"] and (
            "repository_archived" in row["risk_flags"]
            or "repository_disabled" in row["risk_flags"]
            or "repository_inactive_over_180d" in row["risk_flags"]
            or "license_not_detected" in row["risk_flags"]
        )
    ]
    maintenance_watch.sort(
        key=lambda row: (
            bool(row.get("archived")),
            row.get("last_push_age_days") or 0,
            row.get("name") or "",
        ),
        reverse=True,
    )

    npm_adoption = [
        {
            "package_name": name,
            "latest_version": item.get("latest_version"),
            "downloads_last_7_days": item.get("downloads_last_7_days", 0),
            "downloads_last_30_days": item.get("downloads_last_30_days", 0),
            "downloads_30d_delta_since_last_sample": item.get("downloads_30d_delta"),
            "license": item.get("license"),
            "repository_url": item.get("repository_url"),
            "deprecated": item.get("deprecated"),
            "observed_at": item.get("observed_at"),
            "source_urls": item.get("source_urls"),
        }
        for name, item in npm.items()
    ]
    npm_adoption.sort(key=lambda row: (row["downloads_last_30_days"], row["downloads_last_7_days"]), reverse=True)
    npm_rising = [
        row for row in npm_adoption
        if isinstance(row["downloads_30d_delta_since_last_sample"], int)
        and row["downloads_30d_delta_since_last_sample"] > 0
    ]
    npm_rising.sort(key=lambda row: row["downloads_30d_delta_since_last_sample"], reverse=True)

    vuln_packages = [
        {
            "package_key": key,
            "name": item.get("name"),
            "version": item.get("version"),
            "registry_servers": item.get("registry_server", "").split("|"),
            "vulnerability_ids": item.get("vulnerability_ids") or [],
            "vulnerability_count": item.get("vulnerability_count", 0),
        }
        for key, item in osv.items()
        if item.get("vulnerability_ids")
    ]
    vuln_packages.sort(key=lambda row: (-len(row["vulnerability_ids"]), row["package_key"]))

    snapshot = {
        "schema_version": "1.0.0",
        "generated_at": now.isoformat(),
        "product": "LEGION Signal Mine",
        "description": "Longitudinal public-source intelligence for the MCP and AI-agent infrastructure ecosystem.",
        "data_scope": {
            "registry_records": len(entities),
            "unique_servers": len(current_servers),
            "github_repositories_observed": len(repos),
            "unique_package_versions": len(unique_packages),
            "npm_package_names_with_download_metrics": len(npm),
            "npm_package_versions_checked_by_osv": len(osv),
            "packages_with_known_osv_findings": len(vuln_packages),
        },
        "registry_status_counts": status_counts,
        "adoption_leaders": adoption[:100],
        "npm_adoption_leaders": npm_adoption[:100],
        "npm_rising_packages": npm_rising[:100],
        "rising_projects": rising[:100],
        "maintenance_watch": maintenance_watch[:200],
        "vulnerability_watch": vuln_packages[:200],
        "servers": sorted(server_rows, key=lambda row: row["name"] or ""),
        "methodology": {
            "adoption_leaders": "Sorted by GitHub stargazers, then forks; only sampled public repositories.",
            "rising_projects": "Star change divided by elapsed time between the last two observations; no score is emitted before two samples.",
            "maintenance_watch": "Explicit flags for archived/disabled repositories, missing detected SPDX licence, and last push older than 180 days.",
            "vulnerability_watch": "Version-specific npm package queries against OSV; no source-code or binary scanning is implied.",
            "npm_adoption": "npm last-month range API daily counts; packages are sampled in rotating cohorts, and deltas compare overlapping 30-day windows between samples.",
            "unknowns": "Missing repository metrics, licences or package versions remain unknown and are not treated as clean.",
            "limitations": "GitHub sampling rotates over the discovered repository set. Rankings describe observed signals and are not quality, safety, investment or security certifications.",
        },
    }
    write_json(ledger / "snapshots" / "market_latest.json", snapshot)
    dated = ledger / "snapshots" / "daily" / now.strftime("%Y") / now.strftime("%m") / (now.strftime("%Y-%m-%d") + ".json")
    write_json(dated, snapshot)
    return {
        "servers": len(current_servers),
        "adoption_leaders": len(adoption[:100]),
        "npm_adoption_leaders": len(npm_adoption[:100]),
        "npm_rising_packages": len(npm_rising[:100]),
        "rising_projects": len(rising[:100]),
        "maintenance_watch": len(maintenance_watch),
        "vulnerability_watch": len(vuln_packages),
        "snapshot": str((ledger / "snapshots" / "market_latest.json").as_posix()),
    }


def _read(path: Path, default: Any) -> Any:
    try:
        import json
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default
