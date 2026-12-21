# Procurement Quote Evidence Kit v1.1

[![Public MCP registry and demo](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml) [![Public site and buyer path](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml/badge.svg)](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/zerogemo/legion-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/zerogemo/legion-mcp) [![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/github-com-zerogemo-legion-mcp-tree-main-products-procurement-quote-evidence)

Compare supplier offers at the quantity you actually need to order. The kit is an offline batch CLI for procurement operators and AI-agent integrators who need a reproducible comparison record.

**Product page:** [English](https://zerogemo.github.io/legion-mcp/procurement-quote-evidence/) · [Français](https://zerogemo.github.io/legion-mcp/procurement-quote-evidence/fr/).

See the [LEGION security evidence register](../../docs/SECURITY_ASSURANCE.md) for the automated repository checks and the limits of what they establish.

**One-time download: €7 before applicable taxes.**  
**Purchase:** https://payhip.com/b/SGMY7?utm_source=github&utm_medium=readme&utm_campaign=procurement_quote_kit  
**Free one-item demo:** https://legion-api.com/agent-commerce/  
**Public MCP endpoint:** https://legion-api.com/agent-commerce/mcp — tool: `compare_supplier_quotes`

## How checkout works

The live MCP catalog lists this kit at **€7 EUR**. The `get_purchase_link` tool returns the Payhip hosted checkout URL. Applicable taxes are calculated at checkout. Machine payment is not enabled: the buyer completes the transaction on Payhip. The MCP server does not process, receive, or confirm payment.

## Connect the public MCP endpoint

The remote endpoint is published and active in the **Official MCP Registry** as `io.github.zerogemo/legion-agent-commerce@1.0.1` ([official registry record](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest)). See the [registry server manifest](../../blob/main/server.json), [successful publication workflow](https://github.com/zerogemo/legion-mcp/actions/runs/48484058353). The registry record and public demo are smoke-tested daily by the [verification workflow](https://github.com/zerogemo/legion-mcp/actions/workflows/check-official-mcp-registry.yml), including a check that the live comparison matches the published worked-example digest. The [public-site monitor](https://github.com/zerogemo/legion-mcp/actions/workflows/check-public-site.yml) also verifies the buyer pages, CTA tracking, sitemap and discovery files. See also the [English client setup guide](https://github.com/zerogemo/legion-mcp/blob/main/docs/CONNECT-MCP-CLIENTS.md) and [French client setup guide](https://github.com/zerogemo/legion-mcp/blob/main/docs/CONNECT-MCP-CLIENTS-FR.md).

## Practical quote-comparison guides

- [English: compare supplier quotes at the quantity you actually need](https://legion-api.com/agent-commerce/quote-comparison-guide/).
- [Français : comparer les devis fournisseurs au coût livré](https://legion-api.com/agent-commerce/fr/guide-comparaison-devis/).

## Is this kit the right fit?

This is a narrow calculation and evidence tool, not a supplier marketplace or a complete procurement platform.

Choose a simple browser comparator when you only need an occasional, one-off comparison and prefer a point-and-click interface. Buy this kit when you need a repeatable workflow that can be run locally and in batches:

- process up to **100 requested line items per batch**, with up to **15 supplier offers per line**;
- normalize offers against the quantity that must actually be ordered, including pack sizes, minimums and pack increments;
- keep quote inputs and calculations on the local machine after setup;
- preserve machine-readable JSON receipts with explicit exclusion reasons;
- independently recalculate a receipt against a trusted copy of the original request.

The kit is most relevant to recurring quote intake, procurement operations with structured JSON data, and developers building repeatable purchasing-support workflows. The free public MCP demo is useful for trying one item before deciding; it does not replace the offline batch package.

Do **not** buy this kit if your main requirement is PDF/OCR extraction, supplier discovery, supplier identity or sanctions checks, live inventory or price feeds, foreign-exchange conversion, automatic tax/duty calculation, purchase-order approval, or payment execution. Those are outside its scope.

## Worked example: why the lower pack price loses

The free example requests 100 units. One quote supplies 100 for €92.00 delivered. The lower pack-price quote requires an order of 108 units and costs €95.25 delivered. A third quote has unknown shipping and is excluded.

1. Open the [example input JSON](https://legion-api.com/agent-commerce/quote-example.json) and locate the requested quantity and shipping costs.
2. Run the [live one-item comparison](https://legion-api.com/agent-commerce/?utm_source=github&utm_medium=readme&utm_campaign=procurement_quote_kit#worked-example) or inspect the [saved JSON receipt](https://legion-api.com/agent-commerce/quote-result-example.json).
3. Confirm the landed totals, delivered units and exclusion reason. Then use the offline kit when the comparison needs multiple line items and a saved batch receipt.

Use fictional or explicitly public inputs for the public demo. Run actual confidential supplier quotes locally after setup.

Run [`try-public-demo.py`](try-public-demo.py) with Python 3.10+ and curl to reproduce the public comparison from the terminal. It sends only the fictional sample and checks that the live receipt digest matches the published example. For a three-line offline batch and its recalculable receipt, see the [French worked guide](https://legion-api.com/agent-commerce/fr/?utm_source=github&utm_medium=product_readme&utm_campaign=procurement_quote_kit).

## What it compares

For each requested item and delivery zone, the CLI normalizes supplier offers against the actual requested quantity. It accounts for:

- units per pack, minimum packs and pack increments;
- available stock and delivery windows;
- goods price, shipping and other known fees;
- item, destination, currency and tax-basis mismatches;
- quote validity dates.

Incomplete or incompatible offers are excluded with explicit reasons rather than ranked as if their missing costs were zero. It can process **up to 100 line items per batch**, with **up to 15 supplier quotes per line**.

## What the buyer receives

The v1.1 ZIP contains:
- the Python batch CLI and comparison engine;
- a JSON input schema;
- a worked request and machine-readable result;
- SHA-256 integrity verification;
- independent recalculation against the original request.

The receipt preserves inputs, comparable offers, exclusions, delivered totals and selected lowest-cost quote IDs. Recalculation with a trusted copy of the original request can detect altered totals even if the receipt's public hashes were recomputed.

## Quick start

Requirements: Python 3.10+.

```bash
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt

python procurement.py schema
python procurement.py compare examples/request.json > result.json
python procurement.py verify result.json
python procurement.py verify result.json --request examples/request.json
```

All calculations run locally after setup. The kit does not upload quote data, contact suppliers, place orders or submit payment. The public MCP demo is a separate free one-item example.

## Important boundaries

- Use one currency and tax basis per line. The tool does not perform FX conversion or calculate tax/duty rates.
- Enter shipping and other fees for the actual order quantity. Unknown costs stay unknown and exclude an offer from the comparable ranking.
- A SHA-256 digest verifies file integrity; it does not prove who issued a supplier quote.
- The receipt is a record of the calculation, not a supplier signature, purchase order, approval or payment instruction. The public MCP purchase-link tool opens Payhip's hosted checkout for the €7 kit; the customer completes payment on Payhip. The live offer reports tax calculation at checkout and does not enable machine payment. The MCP server does not process a payment.
- The included sample data is fictional and is not a customer result or a live supplier quotation.
- This is a calculation and evidence aid, not procurement, tax, customs or legal advice.

## Machine-readable batch receipt contract

Integrators can validate the v1.1 batch output against the public [JSON Schema](../../schemas/procurement-batch-receipt.schema.json) and inspect a [three-line example receipt](../../schemas/examples/procurement-batch.receipt.example.json). The contract identifier is `legion-procurement-batch/1`; it documents successful comparisons, no-comparable-offer results, invalid input rows and duplicate quote IDs.

The schema validates structure, not cryptographic integrity. Integrators can use the repository's dependency-free [Python verifier](../../scripts/verify_procurement_receipt.py) or [Node.js verifier](../../scripts/verify_procurement_receipt.mjs) to check a downloaded receipt's structure and SHA-256 digests without installing the paid kit. For calculation integrity, use the buyer CLI's `verify --request` with a trusted original request to independently recalculate results. SHA-256 does not authenticate the supplier or prove who created a receipt. See the [schema notes](../../schemas/README.md) for the canonicalization and trust boundaries.

## Try before buying

The free public MCP demo accepts one request and returns a structured comparison:
https://legion-api.com/agent-commerce/

The demo and package are separate: the package adds offline batch processing, up to 100 lines, local CLI use and buyer-side receipt verification.
