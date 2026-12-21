# LEGION ATLAS — GPU Supply Intelligence

ATLAS is a set of independent daily miners that preserve a time series of publicly listed GPU compute prices and catalogue facts, together with source provenance and tamper-evident manifests.

It is a data asset, not a GPU marketplace comparison front-end.

## Independent miners

| Agent | Public source | Observations |
|---|---|---|
| gpu-price-runpod | RunPod public pricing page | Model, advertised VRAM, hourly Pod rate, source update date |
| gpu-price-nebius | Nebius public pricing page | GPU model, vCPU/RAM where listed, on-demand and preemptible GPU-hour prices |
| gpu-price-google-cloud | Google Cloud GPU price sheet | GPU model, memory, on-demand and 1-/3-year GPU-hour prices |
| gpu-price-azure-retail | Microsoft Azure Retail Prices API | GPU VM SKU, region, meter, currency and instance-hour retail price |

The miners use unauthenticated GET requests to public price pages or the documented unauthenticated Azure Retail Prices endpoint. One daily collection is scheduled. No account keys are required, no compute is provisioned, and no purchase or login operation is performed.

## What ATLAS records

Each observation contains:
- provider and entity identifiers;
- GPU model/family, memory and count when the source explicitly states them;
- region when the source explicitly states it;
- billing model and exact price basis (GPU-hour or instance-hour);
- currency and source-effective date when provided;
- collection timestamp, source URL, response SHA-256 and a short fact excerpt with its own SHA-256.

capacity_status is deliberately not_observed. A public price listing is not proof that a GPU is currently available to rent. Prices for an entire VM are not converted into per-GPU rates without a sourced GPU count. GPU-only prices and whole-instance prices are never silently mixed.

## Value created by accumulation

The daily event stream supports:
- price history and price-change detection;
- coverage and pricing dispersion by exact GPU model and billing type;
- source drift detection and historical reconstruction;
- regional price curves where the source exposes a region;
- future supply, reliability and utilization signals when a lawful source provides those fields.

The most defensible asset is the accumulated, source-backed event history and the provenance pipeline—not a static list of today's prices.

## Storage design

Daily runs are written to atlas-ledger (a dedicated data branch):
- runs/YYYY-MM-DD/<time>-<run-id>/observations.jsonl
- runs/YYYY-MM-DD/<time>-<run-id>/agent_runs.jsonl
- runs/YYYY-MM-DD/<time>-<run-id>/market_signals.json
- runs/YYYY-MM-DD/<time>-<run-id>/manifest.json
- ledger.jsonl (append-only hash chain)

manifest.json hashes each run file; ledger.jsonl chains each manifest to the previous entry. This makes later modification detectable against a trusted ledger head. It is not a digital signature or independent timestamp authority.

## Run locally

Requires Python 3.10+ and the standard library only:

    python -m atlas.runner --output /tmp/atlas-run
    python -m atlas.integrate --run-dir /tmp/atlas-run --ledger-root ./atlas-ledger --run-id local
    python -m atlas.verify_ledger --root ./atlas-ledger

## Data discipline

- Never fabricate missing fields. Use null when the source does not disclose a value.
- Keep provider-specific unit economics separate.
- Record exact source and capture time; do not overwrite old runs.
- Do not scrape authenticated pages, bypass access controls, or deploy instances.
- Use small, polite daily requests; keep only the structured observations and short fact excerpts, not copies of entire provider pages.
