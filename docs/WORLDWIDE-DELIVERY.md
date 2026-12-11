# Worldwide suite delivery audit

The baseline is `5741ff753903f41a43dfb009ea4fdb4c1f00f557` from zerogemo/legion-mcp. The local checkout held unrelated in-progress changes. The implementation uses a separate worktree from remote main. Baseline tests were 47 Node tests and 5 Python unittest cases.

| Component | Baseline and reuse | Main limitation |
| --- | --- | --- |
| Purchase Desk | Browser module, quote CSV and input JSON, approval annotation and deterministic evidence | One request context, exact matching unit, no order issuance |
| Demand Planner | Recipe CSV plus forecast and stock CSV, yield, buffer, purchase request and digest report | Manual counts and single stock snapshot, no POS |
| Margin Watch | Receipt verification, portion costing, CSV recipe import, CLI and snapshots | Prior rate used floating point. Missing costs remain incomplete. Local history only |
| Procurement Quote Evidence | Separate Python/Node batch verifiers and retained published fixture | Remote MCP service and paid archive outside this branch |
| Web | Static Pages workflow, standalone offline assets and public-site monitoring | GitHub Pages was disabled on the canonical repository during inspection |
| Wider LEGION | Gateway and billing are independent production workspaces | No runtime, payment or production permission changes |

- Implemented · ISO currencies, exact money CSV parsing/display, new margin algorithm with legacy verifier, multilingual kitchen and procurement workspaces, verification/replay, file adapter, seven sector pages, three public guides and discoverability metadata.
- Deployment · Workflow can build the static artifact on pull requests. Publication needs configured hosting and a merge. The default canonical base is the repository's intended GitHub Pages URL and can be overridden with LEGION_SITE_BASE.
- Commercial · The existing procurement kit remains a separate offer. The suite is an alpha evaluation path. Hosted identity, tenant isolation, operational restore, recurring quotas, real POS or ERP connectivity and marketplace review remain pending.
- Evidence · Replayed calculations preserve source inputs but do not establish supplier authenticity. No traffic, conversion, revenue, spreadsheet savings or customer acceptance measured. Test datasets and reviewer names are fictitious.
