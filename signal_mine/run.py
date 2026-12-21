from __future__ import annotations

import argparse
import json
import os
import sys
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .github_miner import GitHubPulseMiner
from .io import write_json
from .osv_miner import OSVMiner
from .npm_miner import NpmPulseMiner
from .registry_miner import RegistryMiner
from .signals import build_market_snapshot


def main() -> int:
    parser = argparse.ArgumentParser(description="Run the independent LEGION Signal Mine agents.")
    parser.add_argument("--ledger-dir", required=True, help="Path to the checked-out data ledger.")
    parser.add_argument("--repo-budget", type=int, default=400, help="GitHub repositories sampled per run.")
    parser.add_argument("--osv-budget", type=int, default=1000, help="npm package versions checked against OSV per run.")\n    parser.add_argument("--npm-budget", type=int, default=500, help="npm package names sampled for adoption per run.")
    args = parser.parse_args()

    ledger = Path(args.ledger_dir).resolve()
    ledger.mkdir(parents=True, exist_ok=True)
    observed_at = datetime.now(timezone.utc)
    run_id = observed_at.strftime("%Y%m%dT%H%M%SZ")
    result: dict[str, Any] = {
        "schema_version": "1.0.0",
        "run_id": run_id,
        "started_at": observed_at.isoformat(),
        "status": "complete",
        "agents": {},
    }

    # Agent 1: the source registry. If pagination or a source request fails,
    # no checkpoint is advanced and the run stops before enrichment.
    registry_stats = RegistryMiner(ledger, observed_at).run()
    result["agents"]["registry"] = {"status": "complete", **registry_stats}
    entities_path = ledger / "state" / "registry_entities.json"
    entities = json.loads(entities_path.read_text(encoding="utf-8"))

    # Agent 2: a rotating, bounded GitHub repository panel. Changes observed
    # in the registry are promoted to today's priority cohort.
    token = os.environ.get("GITHUB_TOKEN")
    github_stats = GitHubPulseMiner(
        ledger,
        observed_at,
        token=token,
        budget=max(0, args.repo_budget),
    ).run(entities, set(registry_stats.get("repository_urls_changed", [])))
    github_status = "complete" if github_stats["errors"] == 0 else "partial"
    result["agents"]["github_pulse"] = {"status": github_status, **github_stats}
    if github_status == "partial":
        result["status"] = "partial"

    # Agent 3: measure npm package adoption and current release metadata.
    try:
        npm_stats = NpmPulseMiner(
            ledger, observed_at, budget=max(0, args.npm_budget)
        ).run(entities)
        npm_status = "complete" if npm_stats["errors"] == 0 else "partial"
        result["agents"]["npm_pulse"] = {"status": npm_status, **npm_stats}
        if npm_status == "partial":
            result["status"] = "partial"
    except Exception as exc:
        result["agents"]["npm_pulse"] = {
            "status": "error",
            "error_type": type(exc).__name__,
            "message": str(exc)[:240],
        }
        result["status"] = "partial"

    # Agent 4: match published npm package versions against OSV. It is an\n    # advisory-data lookup, not a code, binary or runtime security scan.
    try:
        osv_stats = OSVMiner(ledger, observed_at, budget=max(0, args.osv_budget)).run(entities)
        result["agents"]["osv"] = {"status": "complete", **osv_stats}
    except Exception as exc:
        result["agents"]["osv"] = {
            "status": "error",
            "error_type": type(exc).__name__,
            "message": str(exc)[:240],
        }
        result["status"] = "partial"

    # Agent 4: deterministic signal compiler. It preserves missing values as
    # unknown and does not issue a security/quality certification.
    signal_stats = build_market_snapshot(ledger, observed_at)
    result["agents"]["signal_compiler"] = {"status": "complete", **signal_stats}
    result["completed_at"] = datetime.now(timezone.utc).isoformat()
    result["provenance"] = {
        "registry": "https://registry.modelcontextprotocol.io/v0.1/servers",
        "github": "https://api.github.com/repos/{owner}/{repo}",
        "osv": "https://api.osv.dev/v1/querybatch",\n        "npm_downloads": "https://api.npmjs.org/downloads/range/last-month/{package}",\n        "npm_registry": "https://registry.npmjs.org/{package}/latest",
        "collector_version": "0.1.0",
        "network_mode": "read-only public APIs",
        "stored_content": "normalized metadata, metrics, vulnerability references and source URLs; no source files or response bodies",
    }

    year, month = observed_at.strftime("%Y"), observed_at.strftime("%m")
    run_path = ledger / "runs" / year / month / f"{run_id}.json"
    write_json(run_path, result)
    write_json(ledger / "runs" / "latest.json", result)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("Signal Mine interrupted; incomplete registry sync checkpoints are not advanced.", file=sys.stderr)
        raise SystemExit(130)
    # advisory-data lookup, not a code, binary or runtime security scan.
    try:
        osv_stats = OSVMiner(ledger, observed_at, budget=max(0, args.osv_budget)).run(entities)
        result["agents"]["osv"] = {"status": "complete", **osv_stats}
    except Exception as exc:
        result["agents"]["osv"] = {
            "status": "error",
            "error_type": type(exc).__name__,
            "message": str(exc)[:240],
        }
        result["status"] = "partial"

    # Agent 4: deterministic signal compiler. It preserves missing values as
    # unknown and does not issue a security/quality certification.
    signal_stats = build_market_snapshot(ledger, observed_at)
    result["agents"]["signal_compiler"] = {"status": "complete", **signal_stats}
    result["completed_at"] = datetime.now(timezone.utc).isoformat()
    result["provenance"] = {
        "registry": "https://registry.modelcontextprotocol.io/v0.1/servers",
        "github": "https://api.github.com/repos/{owner}/{repo}",
        "osv": "https://api.osv.dev/v1/querybatch",
        "collector_version": "0.1.0",
        "network_mode": "read-only public APIs",
        "stored_content": "normalized metadata, metrics, vulnerability references and source URLs; no source files or response bodies",
    }

    year, month = observed_at.strftime("%Y"), observed_at.strftime("%m")
    run_path = ledger / "runs" / year / month / f"{run_id}.json"
    write_json(run_path, result)
    write_json(ledger / "runs" / "latest.json", result)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("Signal Mine interrupted; incomplete registry sync checkpoints are not advanced.", file=sys.stderr)
        raise SystemExit(130)
