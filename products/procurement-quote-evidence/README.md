# Procurement Quote Evidence Kit v1.1

Compare supplier offers at the quantity you actually need to order. The kit is an offline batch CLI for procurement operators and AI-agent integrators who need a reproducible comparison record.

**One-time download: €7 before applicable taxes.**  
**Purchase:** https://payhip.com/b/SGMY7?utm_source=github&utm_medium=readme&utm_campaign=procurement_quote_kit  
**Free one-item demo:** https://legion-api.com/agent-commerce/  
**Public MCP endpoint:** https://legion-api.com/agent-commerce/mcp — tool: `compare_supplier_quotes`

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
- The receipt is a record of the calculation, not a supplier signature, purchase order, approval or payment instruction.
- The included sample data is fictional and is not a customer result or a live supplier quotation.
- This is a calculation and evidence aid, not procurement, tax, customs or legal advice.

## Try before buying

The free public MCP demo accepts one request and returns a structured comparison:
https://legion-api.com/agent-commerce/

The demo and package are separate: the package adds offline batch processing, up to 100 lines, local CLI use and buyer-side receipt verification.
