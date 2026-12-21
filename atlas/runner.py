from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from atlas.agents import azure, google_cloud, nebius, runpod
from atlas.schema import canonical_json, utc_now


AGENTS = (
    ("gpu-price-runpod", runpod.run),
    ("gpu-price-nebius", nebius.run),
    ("gpu-price-google-cloud", google_cloud.run),
    ("gpu-price-azure-retail", azure.run),
)


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as stream:
        for row in rows:
            stream.write(canonical_json(row) + b"\n")


def collect(output_dir: Path) -> dict:
    output_dir.mkdir(parents=True, exist_ok=True)
    collected_at = utc_now()
    observations: list[dict] = []
    statuses: list[dict] = []
    succeeded = 0

    for agent_id, execute in AGENTS:
        started = time.monotonic()
        try:
            result = execute(collected_at)
            warnings = []
            if isinstance(result, tuple):
                agent_observations, warnings = result
            else:
                agent_observations = result
            if not isinstance(agent_observations, list):
                raise TypeError("Agent must return a list of observations")
            observations.extend(agent_observations)
            succeeded += 1
            statuses.append({
                "agent_id": agent_id,
                "status": "ok",
                "observations": len(agent_observations),
                "warnings": warnings,
                "duration_seconds": round(time.monotonic() - started, 3),
            })
        except Exception as exc:
            statuses.append({
                "agent_id": agent_id,
                "status": "error",
                "observations": 0,
                "error_type": type(exc).__name__,
                "message": str(exc)[:500],
                "duration_seconds": round(time.monotonic() - started, 3),
            })

    write_jsonl(output_dir / "observations.jsonl", observations)
    write_jsonl(output_dir / "agent_runs.jsonl", statuses)
    summary = {
        "collected_at": collected_at,
        "agents_total": len(AGENTS),
        "agents_succeeded": succeeded,
        "agents_failed": len(AGENTS) - succeeded,
        "observations": len(observations),
        "providers": sorted({row["provider"]["id"] for row in observations}),
        "capacity_is_measured": False,
        "interpretation": "Public price and catalogue observations; provider capacity and live inventory are not inferred.",
    }
    (output_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))
    if succeeded == 0:
        raise SystemExit("All ATLAS source agents failed.")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run independent LEGION ATLAS GPU supply miners.")
    parser.add_argument("--output", type=Path, default=Path("atlas-run"))
    args = parser.parse_args()
    collect(args.output)


if __name__ == "__main__":
    main()
