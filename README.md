# LEGION MCP Contract Observatory

[![Official MCP registry and live demo](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml) [![Procurement receipt contract](https://github.com/zerogemo/legion-mcp/actions/workflows/check-procurement-receipt.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-procurement-receipt.yml) [![Public site and discovery](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml)

Public evidence for selected Model Context Protocol (MCP) input contracts.

**Live matrix:** https://legion-api.com/tlog/contract-matrix/  
**Offline evidence kit:** https://legion-api.com/contract-matrix-kit-20261126-v4.tar.gz  
**Transparency log:** https://legion-api.com/tlog/

**Preparing an MCP release?** [Free preflight and migration workflow](https://zerogemo.github.io/legion-mcp/mcp-release/) · [€9 migration workbook](https://gemmo.gumroad.com/l/cynfgu) (one-time, optional). These are review aids, not a security certification or license to commercialize third-party datasets.

**Digital product catalogue:** [LEGION Boutique](https://legion-api.com/products/) · [GitHub Pages shop](https://zerogemo.github.io/legion-mcp/#shop) · [machine-readable offer catalogue](https://legion-api.com/agent-commerce/catalog.json).

## LEGION Signal Mine — Agent Infrastructure Intelligence

A separate daily mining system is being developed to build a longitudinal, evidence-backed dataset for the MCP and AI-agent infrastructure ecosystem.

- [Signal Mine architecture and data product](docs/LEGION_SIGNAL_MINE.md)
- [Data workers](signal_mine/): official MCP Registry synchronization, GitHub adoption/maintenance pulse, npm download-count intelligence, OSV package-vulnerability matching, and market-signal compilation.
- [Historical public ledger](https://github.com/zerogemo/legion-mcp/tree/data/legion-signal-ledger): previously published events, observations and checkpoints. Treat these as dated records, not a live feed.
- Current collection and longitudinal graph are maintained separately; this public repository runs offline tests only. No private observations are distributed here.

## LEGION Purchase Desk — local stdio MCP server

For confidential supplier and kitchen operations, run LEGION's engines through a local MCP server. Version 0.4.0 exposes thirteen tools for recipe demand forecasting, physical stock checks, supplier quote evaluation, purchase receipts, recipe costing, margin-report verification, direct CSV ingestion and a single-call kitchen procurement cycle. It makes no network requests and stores no input. This is separate from the public remote catalog endpoint.

- [Install and connect Claude Code, Cursor or VS Code](integrations/local-purchase-desk-mcp/README.md)
- [Download desktop extension v0.4.0 (.mcpb)](https://github.com/zerogemo/legion-mcp/releases/download/legion-operations-v0.4.0/legion-operations-local-v0.4.0.mcpb) — install via Claude Desktop → Settings → Extensions → Install Extension.
- [Official MCP Registry record](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-operations-local&version=0.4.0) — active, latest, stdio.
- [Published SHA-256](https://github.com/zerogemo/legion-mcp/releases/download/legion-operations-v0.4.0/legion-operations-local-v0.4.0.mcpb.sha256) · [Tracked registry manifest](registry/legion-operations-local-0.4.0.server.json).
- [Daily registry and release integrity check](scripts/check_local_operations_registry.py) · [Release workflow](.github/workflows/release-local-operations-mcpb.yml).
- [Local server implementation and tests](integrations/local-purchase-desk-mcp/)
- [Complete kitchen demand JSON example](integrations/local-purchase-desk-mcp/examples/kitchen-demand-input.example.json) · [Menu costing JSON example](integrations/local-purchase-desk-mcp/examples/kitchen-menu-input.example.json) · [Supplier quote CSV](integrations/local-purchase-desk-mcp/examples/supplier-quotes.example.csv) · [End-to-end kitchen cycle fixture](integrations/local-purchase-desk-mcp/examples/kitchen-cycle-supplier-quotes.example.csv)
- [CI: local MCP protocol and stdio tests](https://github.com/zerogemo/legion-mcp/actions/workflows/check-local-purchase-desk-mcp.yml)

## LEGION Agent Commerce — connect from MCP clients and n8n

The public Streamable HTTP endpoint is `https://legion-api.com/agent-commerce/mcp`. Connect it to Claude Code, Cursor, VS Code / GitHub Copilot, or n8n's built-in MCP Client node.

- [Integration landing page](https://zerogemo.github.io/legion-mcp/integrations/)
- [Copy-ready MCP client configurations](integrations/mcp-clients/README.md)
- [n8n MCP Client workflow guide](integrations/n8n/README.md)
- [Public fictional request JSON](integrations/mcp-clients/quote-request.example.json)
- [Protocol smoke-test client](products/procurement-quote-evidence/try-public-demo.py)

Use the hosted demo only with fictional or approved non-sensitive quote data. Confidential quote comparison should remain local. The endpoint calculates comparisons but does not authenticate suppliers, approve orders or execute payments.

## LEGION Hospitality Procurement & Margin Suite — €29

For restaurants, cafés, bakeries, catering teams and hospitality operators that want both procurement evidence and kitchen cost control.

- [Buy the two-product suite — €29 one-time](https://gemmo.gumroad.com/l/vkntco) (separate products total €38).
- [Suite overview](https://zerogemo.github.io/legion-mcp/hospitality-suite/).
- Includes the [Global Supplier Quote & Procurement Control Kit](https://gemmo.gumroad.com/l/papfla) and [Kitchen Margin Control Kit v1.2.0](https://gemmo.gumroad.com/l/oqkff).

## Global Supplier Quote & Procurement Control Kit — €19

A practical international procurement template pack for small purchasing teams in hospitality, retail, e-commerce, construction, maintenance, distribution, manufacturing and other recurring-buy categories.

- [Buy the complete 11-file kit — €19, one-time](https://gemmo.gumroad.com/l/papfla)
- [Free RFQ starter download](https://gemmo.gumroad.com/l/mdvhpf) · [Direct CSV file](products/global-procurement-control-kit/rfq-starter-template.csv)
- [Product guide and scope](products/global-procurement-control-kit/README.md)
- [Product landing page](https://zerogemo.github.io/legion-mcp/global-procurement-kit/)

Includes a 25-row formula-driven quote calculator, formula guide, RFQ intake, supplier quote register, purchase decision register, supplier scorecard, fictional multi-currency example, sourcing SOP, KPI dictionary and international readiness checklist. Unknown cost elements remain unknown; human approval stays separate from a price recommendation. This is a template pack, not a hosted procurement platform or tax/customs advice.

## Procurement Quote Evidence Kit v1.1 — €7

An offline batch CLI for procurement operators and AI-agent integrators who need repeatable supplier-quote comparisons at the actual requested order quantity.

- Up to **100 line items per batch** and **15 supplier offers per line**.
- Normalizes pack sizes, minimums, pack increments, known shipping and fees, stock and delivery windows.
- Keeps calculation local after setup; produces machine-readable JSON receipts and explicit exclusion reasons.
- Recalculates results against a trusted copy of the original request.
- [Free one-item MCP demo](https://legion-api.com/agent-commerce/?utm_source=github&utm_medium=root_readme&utm_campaign=procurement_quote_kit) · [Guide en français et reçu de lot](https://legion-api.com/agent-commerce/fr/?utm_source=github&utm_medium=root_readme&utm_campaign=procurement_quote_kit)
- [Product guide](products/procurement-quote-evidence/README.md) · [Buy the offline kit for €7 before tax](https://payhip.com/b/SGMY7?utm_source=github&utm_medium=root_readme&utm_campaign=procurement_quote_kit)
- [Machine-readable batch receipt schema](schemas/procurement-batch-receipt.schema.json) · [Three-line JSON example](schemas/examples/procurement-batch.receipt.example.json) · [Python verifier](scripts/verify_procurement_receipt.py) · [Node.js verifier](scripts/verify_procurement_receipt.mjs)
- Practical walkthroughs: [English quote-comparison guide](https://legion-api.com/agent-commerce/quote-comparison-guide/) · [Guide pratique en français](https://legion-api.com/agent-commerce/fr/guide-comparaison-devis/)

The MCP endpoint is `https://legion-api.com/agent-commerce/mcp` (Streamable HTTP; tools: `list_offers`, `get_purchase_link`, `preview_delivery_promotion`, `promotion_evidence`, `compare_supplier_quotes`). The kit does not discover or authenticate suppliers, contact them, place purchase orders, execute payments, convert currencies, or calculate tax/duty. SHA-256 checks verify file integrity, not supplier identity. Sample data is fictional. Purchases use Payhip's hosted checkout; taxes are calculated there, and machine payment is not enabled. The MCP server does not process or confirm payment.

## LEGION Kitchen Demand Planner — forecast to replenishment

Turn recipe portions, a physical stock-count CSV and a safety-stock policy into an ingredient reorder plan. It exports a structured request for Purchase Desk only when every required stock record is present and unit-compatible.

- [Open the app source](apps/kitchen-demand-planner/index.html) · [Quick-start and assumptions](apps/kitchen-demand-planner/README.md)
- [Sales-plan CSV sample](apps/kitchen-demand-planner/sample-sales-plan.csv) · [Stock-count CSV sample](apps/kitchen-demand-planner/sample-stock.csv)
- Run from the repository root with `python3 -m http.server 8787`, then open `http://127.0.0.1:8787/apps/kitchen-demand-planner/`.

This is a manual forecast and stock snapshot, not POS / ERP or live inventory integration. Unknown stock blocks the purchase-request export; it is never assumed to be zero.

## LEGION Kitchen Margin Watch — quote-to-menu margin

Turn a verified [Purchase Desk receipt](apps/purchase-desk/README.md) into ingredient unit costs, recipe portion costs, food-cost percentages, price targets and a local supplier price-movement ledger.

- [Open the Kitchen Margin Watch app](apps/kitchen-margin-watch/index.html) · [Quick-start and assumptions](apps/kitchen-margin-watch/README.md)
- [Recipe CSV template](apps/kitchen-margin-watch/recipe-template.csv) · [Fictional recipe example](apps/kitchen-margin-watch/sample-recipes.csv) · [Offline CLI](scripts/kitchen-margin.mjs)
- Run from the repository root with `python3 -m http.server 8787`, then open `http://127.0.0.1:8787/apps/kitchen-margin-watch/`.

The source Purchase Desk receipt is integrity-checked and recalculated before prices are used. Missing ingredient costs remain missing; the app does not silently assume zero. This is a local-first alpha, not yet a hosted multi-tenant SaaS.

## LEGION Purchase Desk — local-first alpha

A browser workspace for operators who compare supplier quotes. It normalizes pack quantities, compares landed totals, applies budget / supplier / delivery rules, records a local human decision and exports a recalculable receipt.

- [Open the app source](apps/purchase-desk/index.html) · [Quick-start and trust boundaries](apps/purchase-desk/README.md) · [Import supplier quote CSV](apps/purchase-desk/quote-template.csv)
- [Fictional restaurant demo input](apps/purchase-desk/sample-input.json) · [Input schema](apps/purchase-desk/input.schema.json)
- Run locally with `python3 -m http.server 8787 --directory apps/purchase-desk`, then open `http://127.0.0.1:8787`.

This is an alpha local-first application, **not a hosted multi-tenant SaaS**. It does not upload quote data, authenticate suppliers, issue legally binding approvals, create purchase orders or execute payments. SaaS expansion is gated on repeated usage and paid-pilot evidence.

## Connect the remote MCP server

**Official MCP Registry:** `io.github.zerogemo/legion-agent-commerce@1.0.1` — successfully published to the official registry on 2026-12-10. See the [publication workflow](https://github.com/zerogemo/legion-mcp/actions/runs/48484058353) and [server manifest](server.json).

The official record and public one-item MCP demo are smoke-tested daily against the manifest and worked-example digest by the [verification workflow](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml). The public website, EN/FR guides, product CTA, sitemap, robots.txt, llms.txt and IndexNow key are also checked by the [daily public-site workflow](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml).

[Active record in the official registry API](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest).

Client setup guides for Claude Code, Cursor, VS Code Copilot and ChatGPT: [Connect LEGION MCP](docs/CONNECT-MCP-CLIENTS.md). [Guide en français](docs/CONNECT-MCP-CLIENTS-FR.md).

## Historical contract-check snapshot — 2026-11-26

This section preserves a dated observation; it is **not a live status report** and must not be interpreted as a statement about the publishers' current schemas or behavior. On 2026-11-26, five tool-level checks across four publisher endpoints were run. All five tested tools returned **CONFORMS** for the specific schema rules tested.

| Publisher | Tool | Required input | additionalProperties | Result |
|---|---|---|---|---|
| Outdoors | `search` | `query` | absent (open by default) | CONFORMS |
| Edgepedia | `search` | `query` | absent (open by default) | CONFORMS |
| EOSL | `search_models` | `query` | absent (open by default) | CONFORMS |
| Total CMS | `search` | `query` | absent (open by default) | CONFORMS |
| Total CMS | `fetch` | `id` | false | CONFORMS |

A CONFORMS result means only that the tested required-field and extra-property rules behaved as declared during this observation. It is not a security certification, penetration test, uptime guarantee, or assessment of prompt injection, authorization, privacy, data retention, or untested tools.

## Method

For each selected tool:

1. Review publisher documentation for public, free, no-auth and read-only operation. A self-declared `readOnlyHint` is not sufficient by itself.
2. Compare the live MCP `tools/list` fingerprint with the selected historical schema in the signed LEGION transparency log. Abort if the full tool-list or selected tool schema differs.
3. Send one nominal warm-up call and exclude it from scoring.
4. Alternate two missing-required tests, two unknown-extra tests and four nominal controls, at a minimum of one second between HTTP POST requests.
5. Persist SHA-256 request/response digests rather than response bodies.
6. Sign the final report using a dedicated Ed25519 `probe` subkey endorsed by the pinned LEGION root.

The current report is Ed25519-signed and its TLOG record signatures and Merkle inclusion proofs verify offline. **It is not Bitcoin-anchored.** No Bitcoin timestamp claim is made.

## Independent verification

The live matrix page links to:
- the signed JSON report;
- the root-pinned public keyring and signed tree head;
- the exact target manifest;
- a standalone Python verifier and its RFC 8785 JCS implementation;
- SHA-256 checksums.

Start at the live matrix page and follow its README. Independently compare the first public key's 32-byte raw public-key SHA-256 with the LEGION root pin displayed on the TLOG page and in the public LEGION dataset README.

Root SHA-256:

`a7c6a35b1c2c81d589a30c2ad628679bdea9da4139d49aa3c42cdde6e1c65036`

Probe subkey ID:

`k1:11ec7bbf99a487313402ebe8ea2cd64d`

Probe subkey public-key SHA-256:

`11ec7bbf99a487313402ebe8ea2cd64dbdb8da9bfdbc66d6cbd122293b4b1c39`

Canonical report SHA-256:

`255f6578b787abc335e5766ab83c48d3cea172c9aa03a1188999b2b6f01c367c`

## Verdict vocabulary

- **CONFORMS** — tested schema rules were enforced.
- **DEVIATION** — a required field was omitted or a forbidden extra property was accepted.
- **STRICTER_THAN_SCHEMA** — the server rejected a property the schema permits.
- **INCONCLUSIVE** — the controls or error evidence did not support a reliable verdict.
- **NOT_TESTED / STALE_SCHEMA** — excluded, untested, or live schema differs from the signed snapshot.

A material adverse finding will not be publicly escalated without a 72-hour publisher right-of-reply window. Corrections can be filed through the repository's publisher-correction issue template.

## Publisher documentation used for the 2026-11-26 historical snapshot

- [Outdoors public MCP documentation](https://theoutdoorsapp.com/ai)
- [Edgepedia developer documentation](https://www.edgepedia.org/developers)
- [EOSL MCP endpoint](https://eosl.ai/mcp)
- [Total CMS public read-only MCP policy](https://totalcms.co/privacy)

For the complete evidence and limitations, use the [live matrix](https://legion-api.com/tlog/contract-matrix/).
