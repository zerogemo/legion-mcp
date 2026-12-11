# LEGION Purchase Desk — alpha

**A local-first purchase decision workspace for small operators and agent integrators.**

Purchase Desk turns a structured request and supplier quotes into a deterministic decision: normalized pack quantities, landed-cost comparison, explicit exclusions, a budget / delivery / supplier policy gate, and a portable JSON receipt.

> This is an alpha browser application, not yet a hosted multi-tenant SaaS. It runs locally and stores the editable request in this browser's local storage. No quote data is uploaded or sent to LEGION.

## Run it

Requires Python 3.10+ or any static HTTP server. No npm install, database, API key, external CDN, or paid service is required.

From the repository root:

    python3 -m http.server 8787 --directory apps/purchase-desk

Open http://127.0.0.1:8787. The app loads a fictional restaurant replenishment example. Edit the JSON input, choose Evaluate decision, and inspect the selected offers and exclusions.

## What it does

- Accepts up to 100 requested lines and 15 supplier quotes per line.
- Normalizes pack size, minimum packs, pack increments, and units actually delivered.
- Compares goods price + known shipping + known fees in integer minor currency units.
- Refuses to rank quotes with unknown shipping, unknown fees, unknown stock, incompatible currency / tax basis / pack unit, expired quote, out-of-stock quantity, or a disallowed supplier.
- Applies a hard request budget, minimum number of comparable quotes, allowed supplier list, delivery-day ceiling and a human-approval threshold.
- Makes a deterministic recommendation using landed total, then delivery time, supplier name and quote ID as tie-breakers.
- Exports a legion-purchase-decision/1 JSON receipt with a SHA-256 digest.
- Imports supplier offers from a strict CSV template with quoted comma / quote support, exact two-decimal money parsing and row-specific errors.
- Exports normalized supplier quote CSV and retains a user-provided source reference (file name, email ID or document locator) on each selected / excluded offer. No source documents are uploaded.
- Verifies receipt integrity and independently recalculates the result from the embedded input.
- Records an operator-entered approval separately from the calculation. A blocked decision cannot be approved.

## CSV quote intake

Download the blank [quote-template.csv](quote-template.csv), fill it in a spreadsheet, and import the finished file into Purchase Desk. The [sample-quotes.csv](sample-quotes.csv) demonstrates the column format. Currency is validated against the bundled ISO 4217 table. Amount precision depends on the code. CSV uses comma separators and dot decimals. A blank currency or tax basis can inherit the active request values during import. Leave shipping, fees, stock or delivery blank only when the corresponding value is genuinely unknown; unknown mandatory comparison inputs cause an explicit exclusion.

The optional `source_reference` column records a local reference such as a document filename, email identifier or internal quote ID. The app does not upload the source document or verify its authenticity.

## Input and output contracts

- Input JSON Schema: input.schema.json
- Fictional restaurant replenishment example: sample-input.json
- Calculation and receipt engine: engine.mjs
- Adversarial tests: ../../tests/purchase-desk.test.mjs

All monetary values are integer minor units. For EUR, 15450 means €154.50. Currency and tax basis must match the request. The app does not convert currency, calculate VAT, customs or duty, authenticate supplier documents, discover suppliers, or contact suppliers.

## Trust boundaries

- A SHA-256 digest detects changes relative to the digest embedded in the exported receipt. It does not prove supplier identity, quote origin, signer identity, or approval authority.
- The receipt's approval record is a typed operator entry, not a cryptographic signature, qualified electronic signature, purchase order, payment instruction or proof of authorization.
- The winner is a calculation recommendation under the supplied inputs and policy. A human remains responsible for confirming the underlying quote and placing an order.
- Use the exact same request input and date to reproduce a calculation. The as_of date is a required input so quote-expiry checks remain deterministic.
- Unknown values are not silently treated as zero.

## Commercial wedge

The initial buyer hypothesis is a small procurement operator who routinely compares emailed supplier offers but does not need a full source-to-pay platform. Potential first verticals include independent hospitality, food service, small retailers, trade contractors and local distributors. These are hypotheses, not validated customer segments.

A useful paid pilot must prove that a customer repeats a real purchasing decision through this workflow, saves measurable time or prevents an avoidable overbuy / hidden-fee error, and is willing to pay. Demo usage, downloads, stars and free trials are not evidence of willingness to pay.

The hosted SaaS expansion is gated on customer evidence. The next product layers would be:

1. Quote intake from PDF / email / CSV with source-page evidence and human correction; never silently invent missing prices.
2. Multi-user approval queues with authenticated identities, immutable event history, role and delegation controls.
3. Supplier catalogue and price-history ingestion, recurring quote requests, and delivery / quality feedback.
4. An API / MCP adapter so agents can prepare a comparison but cannot release a purchase without a policy-approved human decision.
5. Multi-tenant hosted storage, encryption, retention / export controls, metering and billing.

Pricing is not asserted yet. Test one-time per-decision billing against a €19–€49/month solo workflow and a higher team plan only with real buyers. Do not build payment execution or hold customer funds; use established payment providers when there is validated demand.

## Verification

Run the offline test suite with Node.js 22+:

    node --test tests/purchase-desk.test.mjs

CI runs on pushes and pull requests touching this app or its tests. The engine is dependency-free and works in modern browsers with Web Crypto on HTTPS or localhost.

## Status

Alpha prototype. It is not a hosted SaaS, has no accounts, no shared workspace, no OCR, no supplier integrations, no online payments and no external customer validation. The UI and receipt format are being tested before any multi-tenant backend is introduced.
