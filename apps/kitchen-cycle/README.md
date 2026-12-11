# LEGION Kitchen Cycle

A browser-local UI for the same one-call engine used by LEGION Operations MCP.

## Run locally

From the repository root:

```bash
python3 -m http.server 8787
```

Open `http://127.0.0.1:8787/apps/kitchen-cycle/`.

## Inputs

- Recipe/menu CSV (same schema as Kitchen Margin Watch).
- Planned portions CSV.
- Manual physical stock-count CSV.
- Supplier quote CSV (optional until a reorder request exists).

The UI reads only the files explicitly selected in the browser. Each CSV text field is limited to 2 MB. No file is uploaded or sent to a remote service.

## Calculation

The UI imports `apps/kitchen-cycle/engine.mjs`, which is also called by the local MCP server. It therefore uses the same purchase, demand and margin calculation code and the same stop states.

Possible outcomes include:
- `BLOCKED_INCOMPLETE_STOCK`: no purchase comparison or receipt is created.
- `QUOTES_REQUIRED`: the app returns the demand-generated Purchase Desk request without estimating supplier prices.
- `PURCHASE_POLICY_BLOCKED`: the quote policy requires correction/review.
- `READY_FOR_HUMAN_REVIEW`: demand, supplier comparison, receipt and margin report are generated and verified, but approval remains null.

The app never creates a purchase order, contacts a supplier or executes payment. A SHA-256 digest verifies record consistency; it does not prove supplier identity, quote origin or approval authority.

## Exports

Download the full cycle JSON, the individual demand report, purchase receipt and margin report. Missing ingredient costs remain unknown.

Sample CSVs:
- `../kitchen-margin-watch/sample-recipes.csv`
- `../kitchen-demand-planner/sample-sales-plan.csv`
- `../kitchen-demand-planner/sample-stock.csv`
- `../../integrations/local-purchase-desk-mcp/examples/kitchen-cycle-supplier-quotes.example.csv`
