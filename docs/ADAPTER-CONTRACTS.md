# Data adapter contracts

The implemented file path is [scenarioFromCsv](../apps/kitchen-operations/file-adapter.mjs). Feed its output to runKitchenScenario. Stage contracts run in the browser or Node without network credentials.

| Source | Normalized contract | Responsibility |
| --- | --- | --- |
| Recipe and operations files | Recipe, portion and stock CSV | Stable IDs, explicit units and currency |
| Supplier catalog, quote or invoice | Purchase Desk input or quote CSV | Pack, shipping, fees, tax basis, validity, stock, currency and original source |
| POS sales | Proposed SalesObservation/1 | Site, item, day and confirmed sales quantity. Preserve void/refund semantics |
| ERP / accounting | Proposed CostObservation/1 | Effective date, quantity, unit, cost, currency, tax basis and source ID |
| Inventory systems | Proposed StockObservation/1 | Counted quantity, unit, time and location. Preserve unknown versus confirmed zero |
| API / MCP | Existing portable inputs and reports | Keep transport and identity outside deterministic calculation |

Proposed remote envelopes include contract, source_system, external_record_id, revision, external_site_id, occurred_at, payload and source_reference. Adapters return normalized observations, row errors and a resumable cursor. A tenant-scoped registry resolves external site and item identities through a versioned mapping. Deduplicate by connection, external record ID and revision. Persist accepted data and cursor movement atomically. Reject unsupported currency/unit or unknown required values. Remote adapters are read-only.

Square, Toast, Clover, Lightspeed and UrbanPiper require authorized sandbox access, official documentation, narrow read scopes and tests for pagination, expiry, site mapping, cancellations and duplicates. No remote adapters run in this branch. Invoice extraction would draft an observation for review while preserving the original document. Operators resolve uncertain currency, tax, pack or freight terms.
