# LEGION Signal Mine

## Product objective

LEGION Signal Mine is a continuously maintained intelligence asset for the infrastructure layer of AI agents.

It builds a time-series view of:
- which MCP servers exist and how their published contracts and versions change;
- which software repositories support those servers;
- where adoption is accelerating or declining;
- which projects are becoming inactive, archived, disabled or changing licence metadata;
- which published npm package versions are associated with public OSV advisories.

The product is not a directory copy. Its core asset is the longitudinal history: first-seen dates, version transitions, status changes, repository adoption deltas, maintenance trajectories, licence metadata changes, package-to-server relationships and vulnerability-to-package relationships.

The first customer-facing data product is an **Agent Infrastructure Change and Due-Diligence Feed**. It is designed to become an API, searchable intelligence terminal and machine-readable risk/change feed for AI platform companies, cloud providers, security vendors, agent marketplaces, procurement teams and investment/due-diligence workflows.

## Independent miners

| Worker | Daily task | Data it accumulates |
|---|---|---|
| Registry Miner | Synchronizes official MCP Registry records and version/status changes. | Server/version graph, publication dates, status history, package and remote transport metadata, repository links. |
| GitHub Pulse Miner | Samples a rotating panel of linked GitHub repositories, prioritizing repositories changed in the registry that day. | Stars, forks, watchers, open issues, language, SPDX licence, archive/disabled status, creation/update/push timestamps and daily adoption deltas. |
| NPM Adoption Miner | Queries npm's public 30-day daily-download range and current package metadata for a rotating panel of discovered npm package names. | Daily download counts, 7/30-day totals, latest version, declared licence, deprecation state and source repository links. |
| Vulnerability Miner | Queries versioned npm packages published by MCP servers against OSV's batch API. | Package-version-to-advisory mappings, advisory IDs, aliases, modified dates, severities where published, references and first/last observation. |
| Signal Compiler | Joins the source observations without overwriting history. | Adoption leaders, rising projects, maintenance watch, known-advisory watch, source coverage and daily snapshot. |

All workers are separate Python modules and use the standard library only. There are no calls to private accounts, no arbitrary web crawling, no source-code downloads, no endpoint probing, and no write operations against any upstream service.

## Daily operation

The scheduled workflow runs at **03:17 UTC each day**. It can also be started manually from the GitHub Actions tab on the default branch.

The collection limits for the first operating profile are:
- up to 500 records per official-registry page, following opaque cursor values until the source reports no next cursor;
- up to 500 npm package names per day, in a deterministic rotating cohort;
- up to 400 unique GitHub repositories per day, including repositories discovered through MCP manifests and npm package metadata, in a deterministic rotating cohort;
- up to 1,000 unique npm package/version pairs per day, in batches of 100 to OSV.

The GitHub repository cohort rotates through the complete discovered source set. New or changed repository URLs from that day's registry delta are promoted to the next cohort. The OSV cohort is deterministic and rotates through the package/version universe.

### Registry synchronization protocol

The first run downloads a complete paginated baseline. Subsequent runs use the official registry's `updated_since` parameter with a five-minute overlap and `include_deleted=true`. The same timestamp is held constant across all cursor pages. The local checkpoint advances only after every page has been fetched and applied successfully. Records are deduplicated by server name and version.

This follows the official registry's published aggregator guidance, including its cursor and incremental synchronization requirements. The registry is currently marked as a preview service, so the collector stores source timestamps and raw normalized records rather than assuming the upstream contract is immutable.

## Data architecture

The collector code lives in the default-branch source tree under `signal_mine/`. The long-lived data is stored separately on the `data/legion-signal-ledger` branch to keep daily generated observations out of the application source branch.

Ledger layout:

```text
signal-data/
  state/
    registry_checkpoint.json
    registry_entities.json
    github_latest.json
    npm_latest.json
    osv_latest.json
  events/
    registry/YYYY/MM/YYYY-MM-DD.jsonl
    github/YYYY/MM/YYYY-MM-DD.jsonl
    npm/YYYY/MM/YYYY-MM-DD.jsonl
    osv/YYYY/MM/YYYY-MM-DD.jsonl
  observations/
    github/YYYY/MM/YYYY-MM-DD.jsonl
    npm/YYYY/MM/YYYY-MM-DD.jsonl
    osv/YYYY/MM/YYYY-MM-DD.jsonl
  snapshots/
    registry_latest.json
    market_latest.json
    daily/YYYY/MM/YYYY-MM-DD.json
  runs/
    latest.json
    YYYY/MM/YYYYMMDDTHHMMSSZ.json
  errors/
    github/YYYY/MM/YYYY-MM/YYYY-MM-DD.jsonl
```

The ledger is append-oriented:
- dated event and observation files are only appended to;
- `*_latest.json` files are materialized state indexes;
- the registry checkpoint is updated only after complete pagination;
- every normalized record carries its source, observation time, source URL and SHA-256 content fingerprint;
- run manifests record worker status and coverage counts.

The collector never treats a missing measurement as zero. Missing repository metrics, licences, package versions or advisory matches remain explicit unknowns. A package not queried yet is not described as vulnerability-free.

## Signal definitions

The first version deliberately publishes transparent observations instead of a black-box security score.

**Adoption leaders** are sorted by observed GitHub stars and then forks. Coverage is limited to repositories sampled by the daily rotating worker.

**Rising projects** require at least two observations of the same repository. Star change is divided by the elapsed time between samples. No velocity is inferred from one observation.

**NPM adoption leaders** are sorted by the number of downloads observed in npm's last 30 available days, with the last 7 days shown separately. **NPM rising packages** compare the current 30-day moving total with the prior recorded 30-day total; the delta is labelled as a difference between overlapping windows, not as a non-overlapping monthly growth rate.

**Maintenance watch** flags only measurable conditions: archived/disabled repositories, no detected SPDX licence, and last repository push older than 180 days. A lack of a public GitHub repository is not treated as proof of abandonment.

**Vulnerability watch** matches exact published npm package versions to OSV query results. It does not scan source code, installed binaries, runtime deployments or non-npm package ecosystems.

These signals are inputs to human and automated due diligence, not a certificate, guarantee, investment recommendation or statement that any server is safe or unsafe.

## API and data acquisition rules

1. Official MCP Registry: public, unauthenticated, read-only list API.
2. GitHub: public repository metadata API. The scheduled job uses its scoped GitHub Actions token to stay within the authenticated API rate limit; the token is not written to the ledger.
3. npm: public package download-count and latest package metadata APIs.
4. OSV: public package/version vulnerability query API.
5. Only metadata and facts needed for longitudinal comparison are persisted. No HTML body, source files, private user data, authentication headers or secrets are stored.
5. The ledger contains source URLs and provenance so individual observations can be traced back to the original provider.
6. Source licence and terms must be reviewed before redistributing any upstream content as a commercial dataset. The collector stores metadata and metrics, not copies of source code.

## Operating controls

- Collection is read-only at all upstream providers.
- Workflow permissions are read-only by default; only the scheduled ledger job receives repository contents write permission, and it can push only generated ledger files to the dedicated data branch.
- The mining job runs only for scheduled executions or manual runs dispatched from `main`; it does not run with write permissions on pull requests.
- A single workflow concurrency group prevents simultaneous ledger commits.
- Unit tests mock all upstream APIs. PR validation does not crawl external systems or create data commits.
- Network calls use finite timeouts, bounded retries and bounded daily budgets.
- Source errors are recorded without logging authorization headers or full upstream response bodies.

## Build sequence

1. **Foundation:** incremental registry snapshots, append-only change events, GitHub adoption/maintenance samples, npm package download time series, OSV package matching, daily market snapshot.
2. **Longitudinal intelligence:** version-diff graph, release velocity, ecosystem dependencies, server-to-package-to-advisory graph, first-seen and last-seen timelines.
3. **Enterprise data products:** query API, downloadable historical datasets, change webhooks, SBOM ingestion, supplier/vendor due-diligence exports and bulk intelligence feeds.
4. **Agent services:** MCP tools for search, change detection, dependency exposure and evidence-backed vendor monitoring.

The first milestone is complete when the daily job has executed successfully against the live public sources and the data branch contains the first complete baseline plus its run manifest.
