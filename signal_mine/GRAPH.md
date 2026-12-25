# LEGION Graph and Impact

Signal Mine runs daily at 03:17 UTC and on manual dispatch. The existing
workflow publishes one Git commit under data/legion-signal-ledger after the
registry, graph, reports and partition checks succeed. A push alone tests code.

[Download the latest offline Impact HTML](https://raw.githubusercontent.com/zerogemo/legion-mcp/data/legion-signal-ledger/signal-data/graph/LEGION-Impact.html)
or use Download raw file on GitHub. Open locally in a modern browser.
Paste client alias, registry name, registry version, separated by commas or tabs.
Keep private inventories and exported CSVs off the public branch.
To refresh, download the new edition. The application does not send inventories.

## Outputs under signal-data/graph

- latest.json contains the run and previous UTC identifiers and graph counts.
- history/YYYY/MM/RUN.json tracks added, removed and changed graph names
  between successful runs. The first run establishes the baseline.
- latest.json.gz contains the summary and graph. Each name maps to
  [targetVersionOrNull, {version: [mask, resourceIds]}].
- LEGION-Impact.html embeds that same compressed graph. No server needed.

Masks combine 1 package identifier or registry type, 2 remote URL, 4 transport
or distribution, 8 explicitly required header or environment variable names.
-1 means incomplete or ambiguous, -2 inactive. Zero only means no difference
on these axes. A single active isLatest candidate is required with no competing
latest marker. Resources are P package, R repository or U remote followed by
24 hex characters of SHA-256 over the canonical JSON string. They are grouping
keys, not anonymization. Shared counts cover all versions across distinct names.
A common repository or address does not prove a runtime dependency or failure.
The graph is based on registry metadata only. Upstream omissions do not mean
removal, and npm, GitHub and OSV enrichment status remains in runs/latest.json.

Reproduce with python3 -m unittest discover -s tests from the source checkout.
Run the collector only on a fresh checkout of the ledger. A failed generation
must not be committed. Check graph/latest.json against runs/latest.json and
the latest workflow. The 48 MiB output guard fails closed on excessive growth.
