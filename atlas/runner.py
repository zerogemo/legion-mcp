from __future__ import annotations

import argparse
import concurrent.futures
import json
import time
from pathlib import Path

from atlas.agents import azure, google_cloud, nebius, runpod, vast
from atlas.schema import canonical_json, utc_now


AGENTS = (
    ("gpu-price-runpod", runpod.run),
    ("gpu-price-nebius", nebius.run),
    ("gpu-price-google-cloud", google_cloud.run),
    ("gpu-price-azure-retail", azure.run),
    ("gpu-offer-vast", vast.run),
)


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as stream:
        for row in rows:
            stream.write(canonical_json(row) + b"\n")


def _execute(agent_id: str, execute, collected_at: str):
    started = time.monotonic()
    try:
        result = execute(collected_at)
        warnings = []
        if isinstance(result, tuple):
            observations, warnings = result
        else:
            observations = result
        if not isinstance(observations, list):
            raise TypeError("Agent must return a list of observations")
        skipped = bool(warnings) and not observations and all(item.get("status") == "skipped" for item in warnings)
        status = "skipped" if skipped else "ok"
        return observations, {
            "agent_id": agent_id,
            "status": status,
            "observations": len(observations),
            "warnings": warnings,
            "duration_seconds": round(time.monotonic() - started, 3),
        }
    except Exception as exc:
        return [], {
            "agent_id": agent_id,
            "status": "error",
            "observations": 0,
            "error_type": type(exc).__name__,
            "message": str(exc)[:500],
            "duration_seconds": round(time.monotonic() - started, 3),
        }


def collect(output_dir: Path) -> dict:
    output_dir.mkdir(parents=True, exist_ok=True)
    collected_at = utc_now()
    observations: list[dict] = []
    statuses: list[dict] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(AGENTS)) as pool:
        futures = [
            pool.submit(_execute, agent_id, execute, collected_at)
            for agent_id, execute in AGENTS
        ]
        for future in concurrent.futures.as_completed(futures):
            rows, status = future.result()
            observations.extend(rows)
            statuses.append(status)

    observations.sort(key=lambda row: (row["provider"]["id"], row["entity_id"], row["billing_model"], row["region_code"] or ""))
    statuses.sort(key=lambda row: row["agent_id"])
    successes = sum(1 for row in statuses if row["status"] == "ok")
    skipped = sum(1 for row in statuses if row["status"] == "skipped")
    failed = sum(1 for row in statuses if row["status"] == "error")

    write_jsonl(output_dir / "observations.jsonl", observations)
    write_jsonl(output_dir / "agent_runs.jsonl", statuses)
    summary = {
        "collected_at": collected_at,
        "agents_total": len(AGENTS),
        "agents_succeeded": successes,
        "agents_skipped": skipped,
        "agents_failed": failed,
        "observations": len(observations),
        "providers": sorted({row["provider"]["id"] for row in observations}),
        "capacity_is_measured": False,
        "interpretation": "Public price and catalogue observations; provider capacity and live inventory are not inferred.",
    }
    (output_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))
    if successes == 0:
        raise SystemExit("No ATLAS source agent completed a collection.")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run independent LEGION ATLAS GPU supply miners in parallel.")
    parser.add_argument("--output", type=Path, default=Path("atlas-run"))
    args = parser.parse_args()
    collect(args.output)


if __name__ == "__main__":
    main()
