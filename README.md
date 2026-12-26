# LEGION MCP Contract Observatory

[![Official MCP registry and live demo](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml) [![Procurement receipt contract](https://github.com/zerogemo/legion-mcp/actions/workflows/check-procurement-receipt.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-procurement-receipt.yml) [![Public site and discovery](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml)

Public evidence for selected Model Context Protocol (MCP) input contracts.

**Live matrix:** https://legion-api.com/tlog/contract-matrix/  
**Offline evidence kit:** https://legion-api.com/contract-matrix-kit-20261126-v4.tar.gz  
**Transparency log:** https://legion-api.com/tlog/

## LEGION Signal Mine — Agent Infrastructure Intelligence

A separate daily mining system is being developed to build a longitudinal, evidence-backed dataset for the MCP and AI-agent infrastructure ecosystem.

- [Signal Mine architecture and data product](docs/LEGION_SIGNAL_MINE.md)
- [Data workers](signal_mine/): official MCP Registry synchronization, GitHub adoption/maintenance pulse, npm download-count intelligence, OSV package-vulnerability matching, and market-signal compilation.
- [Append-only data ledger](https://github.com/zerogemo/legion-mcp/tree/data/legion-signal-ledger): a separate branch for dated events, observations, state checkpoints and reproducible snapshots.
- Daily schedule: 03:17 UTC; bounded repository/package cohorts; public read-only source APIs.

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


## Runtime transport compatibility — 2026-12-01

LEGION Guard 0.2.8 is a locally built release candidate that corrects a reproduced MCP 2026 Streamable HTTP metadata-forwarding defect in 0.2.7.

- Guard 0.2.7 dropped per-request HTTP metadata; the public modern-only ProtocolSoup endpoint rejected it with JSON-RPC -32020.
- Guard 0.2.8 forwards protocol/method/name metadata and only schema-declared x-mcp-header values.
- Invalid tools are filtered from each modern tools/list page before diagnostics. Missing schemas, validation/builder failures, duplicate names and logging failures cannot re-expose them. Direct calls are refused locally with -32602, even when the audit logger fails.
- Unsafe integer header omission remains effective under audit-log failure and matches TypeScript MCP SDK 2.4.0 semantics.
- The historic mode=block policy also remains locally enforced if audit logging fails; a blocked call is never forwarded.
- **25/25 unit tests passed.**
- The wheel is byte-reproducible with SOURCE_DATE_EPOCH=1796083200.
- The source distribution contains the 25-case conformance suite, passes twine check, and rebuilds the exact byte-identical wheel.
- A clean PEP 517 isolated build with setuptools>=77 produced wheel and sdist; twine checked both and the sdist retained the same 25-case suite.
- Python MCP 2.3.0 and TypeScript MCP 2.4.0 passed against the modern-only public endpoint through the built wheel; both returned the same seven-tool list and read-only result digest.
- Legacy DexPaprika 2025-11-25 operation remains functional through Guard 0.2.8; both SDKs returned the same 35 network IDs and tool-definition digest still matched LEGION's signed reference.
- Claude Code native CLI 2.1.321 started Guard 0.2.8 from the isolated wheel install and returned Connected; its temporary MCP entry was removed afterwards.

Build identity:
- Wheel SHA-256: f6290a250cc558fd4e35d0d7ab49b83c07ec9a5755bf7be39057bbce4286c580
- Source distribution SHA-256: 59d9854885bf2faa4cecc37fecb6c9570fb9be1ff731939215db1f2e50b982f0
- Proxy module SHA-256: 5ad0a76933c61e0bcc568d6184d5ef0ca1d0064982715dfd647f8a584db86b18
- Patch SHA-256: 7e1e6cc02d4bc3d057493ea4b41de5213276d559c13e8d7f0153a4c7ac2fe2a2
- PEP 517 isolated wheel SHA-256: 1ca41584757ddf63d2b6aab45e2e2b7c6c4417dab666d33b1f8ec08f3ce342d4
- PEP 517 isolated sdist SHA-256: b6d394231e0d467f3fce4c0fb4f54e61db9465a206642f9896c7237604865053

TLOG continuity: the 20-tool DexPaprika definition at leaf 53,894 remains a match. Its inclusion in the Bitcoin-anchored tree of size 83,562 and append-only consistency to the current signed tree of size 92,249 were verified. The historical OTS anchor was cross-checked against two public Bitcoin explorers; local full-node proof-of-work validation was not performed.

Evidence archive SHA-256:
90156842c2932f2fc39153cb673a747355fc1109e3fb1c987c15a1f6f406932f

This remains an unpublished local release candidate. No security certification, customer impact, revenue or third-party deployment is claimed. Claude Code's internal MCP library remains unknown.
