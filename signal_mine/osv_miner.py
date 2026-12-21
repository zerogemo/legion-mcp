from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .http import request_json
from .io import append_jsonl, day_path, fingerprint, read_json, write_json

OSV_QUERY_BATCH = "https://api.osv.dev/v1/querybatch"
BATCH_SIZE = 100


def collect_npm_packages(entities: dict[str, dict[str, Any]]) -> list[dict[str, str]]:
    packages: dict[str, dict[str, str]] = {}
    for item in entities.values():
        server = item.get("server") or {}
        server_name = str(server.get("name", ""))
        for package in server.get("packages") or []:
            if not isinstance(package, dict):
                continue
            if str(package.get("registryType", "")).lower() != "npm":
                continue
            identifier = package.get("identifier")
            version = package.get("version")
            if not isinstance(identifier, str) or not identifier.strip():
                continue
            if not isinstance(version, str) or not version.strip() or version.lower() in ("latest", "*", "unknown"):
                continue
            name = identifier.strip()
            key = f"npm::{name}::{version}"
            existing = packages.setdefault(key, {
                "ecosystem": "npm",
                "name": name,
                "version": version,
                "package_key": key,
                "registry_server": server_name,
            })
            if server_name and server_name not in existing["registry_server"].split("|"):
                existing["registry_server"] += "|" + server_name
    return [packages[key] for key in sorted(packages)]


def _compact_vulnerability(vuln: dict[str, Any]) -> dict[str, Any]:
    severity = []
    for item in vuln.get("severity") or []:
        if isinstance(item, dict):
            severity.append({"type": item.get("type"), "score": item.get("score")})
    refs = [
        item.get("url")
        for item in (vuln.get("references") or [])
        if isinstance(item, dict) and item.get("url")
    ][:12]
    aliases = sorted(set(str(item) for item in (vuln.get("aliases") or [])))
    return {
        "id": vuln.get("id"),
        "aliases": aliases,
        "published": vuln.get("published"),
        "modified": vuln.get("modified"),
        "summary": str(vuln.get("summary") or "")[:500],
        "database_specific_severity": (vuln.get("database_specific") or {}).get("severity"),
        "severity": severity,
        "references": refs,
        "source_url": f"https://osv.dev/vulnerability/{vuln.get('id')}" if vuln.get("id") else "https://osv.dev/",
    }


class OSVMiner:
    """Match published npm server packages against OSV's batch query API."""

    def __init__(
        self,
        ledger: Path,
        observed_at: datetime,
        *,
        budget: int = 1000,
    ):
        self.ledger = ledger
        self.observed_at = observed_at.astimezone(timezone.utc)
        self.day = self.observed_at.strftime("%Y-%m-%d")
        self.budget = budget
        self.latest_path = ledger / "state" / "osv_latest.json"

    def run(self, entities: dict[str, dict[str, Any]]) -> dict[str, Any]:
        all_packages = collect_npm_packages(entities)
        previous: dict[str, dict[str, Any]] = read_json(self.latest_path, {})
        cohort = self._cohort(all_packages)
        observations: list[dict[str, Any]] = []

        for start in range(0, len(cohort), BATCH_SIZE):
            batch = cohort[start:start + BATCH_SIZE]
            request_items = [
                {
                    "package": {"name": item["name"], "ecosystem": item["ecosystem"]},
                    "version": item["version"],
                }
                for item in batch
            ]
            response = request_json(
                OSV_QUERY_BATCH,
                method="POST",
                body={"queries": request_items},
                timeout=30,
                retries=4,
            )
            results = response.get("results")
            if not isinstance(results, list) or len(results) != len(batch):
                raise RuntimeError("OSV response did not preserve the query batch shape")
            for package, result in zip(batch, results):
                vulns = [
                    _compact_vulnerability(item)
                    for item in (result.get("vulns") or [])
                    if isinstance(item, dict)
                ]
                vulns.sort(key=lambda item: (item.get("id") or ""))
                observations.append({
                    "observed_at": self.observed_at.isoformat(),
                    "source": "osv-querybatch",
                    "source_url": OSV_QUERY_BATCH,
                    **package,
                    "vulnerability_count": len(vulns),
                    "vulnerabilities": vulns,
                    "content_sha256": fingerprint({
                        "package": package["package_key"],
                        "vulnerabilities": vulns,
                    }),
                })

        latest = dict(previous)
        events: list[dict[str, Any]] = []
        for record in observations:
            key = record["package_key"]
            old = previous.get(key)
            old_ids = set(old.get("vulnerability_ids", [])) if old else set()
            new_ids = {item["id"] for item in record["vulnerabilities"] if item.get("id")}
            latest[key] = {
                "package_key": key,
                "ecosystem": record["ecosystem"],
                "name": record["name"],
                "version": record["version"],
                "registry_server": record["registry_server"],
                "observed_at": record["observed_at"],
                "vulnerability_ids": sorted(new_ids),
                "vulnerability_count": record["vulnerability_count"],
                "content_sha256": record["content_sha256"],
            }
            added = sorted(new_ids - old_ids)
            removed = sorted(old_ids - new_ids)
            if added or removed:
                events.append({
                    "observed_at": record["observed_at"],
                    "kind": "vulnerability_set_changed" if old else "vulnerability_baseline_created",
                    "package_key": key,
                    "registry_server": record["registry_server"],
                    "added_vulnerability_ids": added,
                    "removed_vulnerability_ids": removed,
                    "source_url": OSV_QUERY_BATCH,
                    "content_sha256": record["content_sha256"],
                })

        observations.sort(key=lambda item: item["package_key"])
        append_jsonl(day_path(self.ledger, "observations/osv", self.day), observations)
        if events:
            append_jsonl(day_path(self.ledger, "events/osv", self.day), events)
        write_json(self.latest_path, latest)

        vulnerable = sum(1 for item in observations if item["vulnerability_count"] > 0)
        finding_count = sum(item["vulnerability_count"] for item in observations)
        return {
            "package_candidates": len(all_packages),
            "queried_today": len(cohort),
            "packages_with_findings": vulnerable,
            "vulnerability_findings": finding_count,
            "events": len(events),
        }

    def _cohort(self, packages: list[dict[str, str]]) -> list[dict[str, str]]:
        if self.budget <= 0 or len(packages) <= self.budget:
            return packages
        start = (self.observed_at.date().toordinal() * self.budget) % len(packages)
        return [packages[(start + index) % len(packages)] for index in range(self.budget)]
