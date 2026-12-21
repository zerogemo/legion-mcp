from __future__ import annotations

import math
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .http import FetchError, request_json
from .io import append_jsonl, day_path, fingerprint, read_json, write_json

GITHUB_API = "https://api.github.com"
MAX_WORKERS = 8


def github_repo_slug(url: str | None) -> str | None:
    if not url:
        return None
    try:
        parsed = urllib.parse.urlsplit(url)
        if parsed.hostname not in ("github.com", "www.github.com"):
            return None
        parts = [part for part in parsed.path.strip("/").split("/") if part]
        if len(parts) < 2:
            return None
        owner, name = parts[0], parts[1]
        if name.endswith(".git"):
            name = name[:-4]
        if not owner or not name or owner.startswith((".", "-")) or name.startswith((".", "-")):
            return None
        return f"{owner}/{name}"
    except ValueError:
        return None


def extract_repo_urls(entities: dict[str, dict[str, Any]], additional_urls: list[str] | None = None) -> list[str]:
    urls: set[str] = set()
    for item in entities.values():
        server = item.get("server") or {}
        repository = server.get("repository")
        if isinstance(repository, dict):
            repository = repository.get("url") or repository.get("uri")
        slug = github_repo_slug(repository if isinstance(repository, str) else None)
        if slug:
            urls.add("https://github.com/" + slug)
    for url in additional_urls or []:
        slug = github_repo_slug(url)
        if slug:
            urls.add("https://github.com/" + slug)
    return sorted(urls)


def choose_daily_cohort(
    urls: list[str],
    *,
    day: str,
    budget: int,
    priority_urls: set[str] | None = None,
) -> list[str]:
    if budget <= 0 or not urls:
        return []
    priority = sorted(set(urls) & (priority_urls or set()))
    selected = priority[:budget]
    remaining = [url for url in urls if url not in set(selected)]
    remaining_budget = budget - len(selected)
    if not remaining or remaining_budget <= 0:
        return selected
    if len(remaining) <= remaining_budget:
        return selected + remaining

    ordinal = datetime.strptime(day, "%Y-%m-%d").date().toordinal()
    start = (ordinal * remaining_budget) % len(remaining)
    cohort = [remaining[(start + index) % len(remaining)] for index in range(remaining_budget)]
    return selected + cohort


def _repo_record(url: str, token: str | None, observed_at: str) -> dict[str, Any]:
    slug = github_repo_slug(url)
    if not slug:
        raise ValueError("Invalid GitHub repository URL")
    api_url = f"{GITHUB_API}/repos/{slug}"
    payload = request_json(api_url, token=token, timeout=20)
    license_obj = payload.get("license") or {}
    owner = payload.get("owner") or {}
    return {
        "observed_at": observed_at,
        "source": "github-rest-api",
        "source_url": api_url,
        "repository_url": payload.get("html_url") or url,
        "full_name": payload.get("full_name") or slug,
        "owner_type": owner.get("type"),
        "created_at": payload.get("created_at"),
        "updated_at": payload.get("updated_at"),
        "pushed_at": payload.get("pushed_at"),
        "default_branch": payload.get("default_branch"),
        "archived": bool(payload.get("archived")),
        "disabled": bool(payload.get("disabled")),
        "visibility": payload.get("visibility"),
        "stargazers_count": int(payload.get("stargazers_count") or 0),
        "forks_count": int(payload.get("forks_count") or 0),
        "watchers_count": int(payload.get("watchers_count") or 0),
        "open_issues_count": int(payload.get("open_issues_count") or 0),
        "subscribers_count": int(payload.get("subscribers_count") or 0),
        "language": payload.get("language"),
        "license_spdx_id": license_obj.get("spdx_id") if isinstance(license_obj, dict) else None,
        "topics": payload.get("topics") or [],
        "size_kb": int(payload.get("size") or 0),
    }


class GitHubPulseMiner:
    """Collect a rotating daily panel of GitHub repository health/adoption data."""

    def __init__(
        self,
        ledger: Path,
        observed_at: datetime,
        *,
        token: str | None,
        budget: int = 400,
        workers: int = MAX_WORKERS,
    ):
        self.ledger = ledger
        self.observed_at = observed_at.astimezone(timezone.utc)
        self.token = token
        self.budget = budget
        self.workers = max(1, min(workers, MAX_WORKERS))
        self.day = self.observed_at.strftime("%Y-%m-%d")
        self.latest_path = ledger / "state" / "github_latest.json"

    def run(
        self,
        entities: dict[str, dict[str, Any]],
        priority_urls: set[str] | None = None,
        extra_repository_urls: list[str] | None = None,
    ) -> dict[str, Any]:
        all_urls = extract_repo_urls(entities, extra_repository_urls)
        cohort = choose_daily_cohort(
            all_urls, day=self.day, budget=self.budget, priority_urls=priority_urls
        )
        previous: dict[str, dict[str, Any]] = read_json(self.latest_path, {})
        latest = dict(previous)
        observed_at = self.observed_at.isoformat()
        observations: list[dict[str, Any]] = []
        errors: list[dict[str, Any]] = []

        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            future_map = {
                pool.submit(_repo_record, url, self.token, observed_at): url
                for url in cohort
            }
            for future in as_completed(future_map):
                url = future_map[future]
                try:
                    record = future.result()
                except FetchError as exc:
                    errors.append({
                        "observed_at": observed_at,
                        "repository_url": url,
                        "status": exc.status,
                        "error_type": type(exc).__name__,
                        "source": "github-rest-api",
                    })
                    continue
                except Exception as exc:
                    errors.append({
                        "observed_at": observed_at,
                        "repository_url": url,
                        "status": None,
                        "error_type": type(exc).__name__,
                        "source": "github-rest-api",
                    })
                    continue

                old = previous.get(url)
                old_stars = int(old.get("stargazers_count") or 0) if old else None
                old_forks = int(old.get("forks_count") or 0) if old else None
                record["star_delta_since_last_sample"] = (
                    record["stargazers_count"] - old_stars if old_stars is not None else None
                )
                record["fork_delta_since_last_sample"] = (
                    record["forks_count"] - old_forks if old_forks is not None else None
                )
                record["previous_sample_at"] = old.get("observed_at") if old else None
                record["days_since_previous_sample"] = _days_between(
                    old.get("observed_at"), observed_at
                ) if old else None
                record["sample_fingerprint"] = fingerprint({
                    key: value for key, value in record.items()
                    if key not in ("observed_at", "previous_sample_at", "days_since_previous_sample",
                                   "star_delta_since_last_sample", "fork_delta_since_last_sample")
                })
                observations.append(record)
                latest[url] = record

        observations.sort(key=lambda item: item["repository_url"])
        errors.sort(key=lambda item: item["repository_url"])
        append_jsonl(day_path(self.ledger, "observations/github", self.day), observations)
        if errors:
            append_jsonl(day_path(self.ledger, "errors/github", self.day), errors)
        write_json(self.latest_path, latest)

        # Emit events only for durable repository lifecycle changes or
        # measurable adoption increments, not every repeated sample.
        events: list[dict[str, Any]] = []
        for record in observations:
            old = previous.get(record["repository_url"])
            if not old:
                kind = "repository_first_observed"
            elif not old.get("archived") and record.get("archived"):
                kind = "repository_archived"
            elif old.get("license_spdx_id") != record.get("license_spdx_id"):
                kind = "repository_license_changed"
            elif record.get("star_delta_since_last_sample") not in (None, 0):
                kind = "adoption_changed"
            else:
                kind = None
            if kind:
                events.append({
                    "observed_at": observed_at,
                    "kind": kind,
                    "repository_url": record["repository_url"],
                    "star_delta": record.get("star_delta_since_last_sample"),
                    "license_before": old.get("license_spdx_id") if old else None,
                    "license_after": record.get("license_spdx_id"),
                    "archived": record.get("archived"),
                    "source_url": record["source_url"],
                    "content_sha256": record["sample_fingerprint"],
                })
        append_jsonl(day_path(self.ledger, "events/github", self.day), events)

        return {
            "candidate_repositories": len(all_urls),
            "selected_today": len(cohort),
            "observations": len(observations),
            "errors": len(errors),
            "events": len(events),
            "next_rotation_days_estimate": math.ceil(len(all_urls) / self.budget) if self.budget else None,
        }


def _days_between(earlier: str | None, later: str) -> float | None:
    if not earlier:
        return None
    try:
        first = datetime.fromisoformat(earlier.replace("Z", "+00:00"))
        second = datetime.fromisoformat(later.replace("Z", "+00:00"))
        return round(max(0.0, (second - first).total_seconds() / 86400), 2)
    except ValueError:
        return None
