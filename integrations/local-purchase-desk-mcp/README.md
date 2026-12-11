# LEGION Operations — Local MCP Server

A local stdio MCP server that connects AI clients to LEGION's procurement and kitchen operations engines. It supports the full, local workflow:

**Recipe + forecast + physical stock → ingredient demand → supplier quote comparison → purchase receipt → recipe and menu margin evidence.**

**Supplier quote and recipe data remain on the computer running this process.** The server imports the existing LEGION engines directly. It makes no network requests, sends no quote data to the hosted endpoint, writes no files and does not execute purchasing actions.

## Requirements

- Node.js 20 or later.
- An MCP-compatible client.
- This repository cloned locally.

## One-click desktop extension

The repository includes an MCPB desktop-extension build. The bundle is published through GitHub Releases and is designed for compatible desktop clients.

- [MCPB manifest and install instructions](MCPB.md)
- [Build and registry publication workflow](https://github.com/zerogemo/legion-mcp/actions/workflows/release-local-operations-mcpb.yml)

For Claude Desktop, download the `.mcpb` release asset and install it through **Settings → Desktop app → Manage → Advanced settings → Install Extension…**.

## Install from source

From the repository root:

```bash
git clone https://github.com/zerogemo/legion-mcp.git
cd legion-mcp/integrations/local-purchase-desk-mcp
npm install
npm start
```

The server communicates over stdio. When started by an MCP client, stdout is reserved for MCP protocol messages. No operational logs are written to stdout.

## Thirteen available tools

### Procurement

1. **`evaluate_purchase_request`** — evaluates a complete `legion-purchase-desk-input/1` request, ranks comparable offers, applies quantity/MOQ/increment/stock/delivery and budget rules, and preserves exclusion reasons.
2. **`create_purchase_receipt`** — creates a SHA-256 digested `legion-purchase-decision/1` receipt. The caller must pass an explicit `created_at` timestamp to make repeated calls reproducible. The `approval` field is always `null`.
3. **`verify_purchase_receipt`** — verifies the digest and independently recalculates the purchase decision.

### Kitchen demand

4. **`calculate_kitchen_demand`** — aggregates recipes and planned portions, adjusts for edible yield, converts supported mass/volume/count units, adds a configurable safety buffer and explicit safety stock, subtracts physical stock, and returns a Purchase Desk request only when stock data is complete and compatible.
5. **`create_kitchen_demand_report`** — creates a digested `legion-kitchen-demand-report/1` with an explicit timestamp.
6. **`verify_kitchen_demand_report`** — verifies the report digest and recalculates the demand from its embedded input.

### Recipe and menu margin

7. **`evaluate_kitchen_menu`** — derives ingredient unit costs from a verified Purchase Desk receipt, then calculates recipe portion costs, food-cost percentages, ingredient margins and suggested menu prices against the operator's target.
8. **`create_kitchen_margin_report`** — creates a digested `legion-kitchen-margin-report/1` using a verified Purchase Desk receipt and menu input.
9. **`verify_kitchen_margin_report`** — verifies the report digest/recalculation and independently re-derives the report's cost snapshot from the original Purchase Desk receipt. The original receipt must be supplied again.

### Direct CSV ingestion

10. **`calculate_kitchen_demand_from_csv`** — accepts recipes, planned portions and physical stock as CSV text, parses each contract locally and calculates demand. A missing stock line blocks the Purchase Desk hand-off.
11. **`evaluate_purchase_request_from_csv`** — accepts supplier quotes as CSV text against an explicit item list. Blank shipping or fees remain unknown and are excluded from comparable offers.
12. **`evaluate_kitchen_menu_from_csv`** — accepts recipe and menu-price CSV text, verifies a supplied Purchase Desk receipt and evaluates portion cost and food-cost percentage.

Each CSV text field is limited to 2 MB. CSV text is supplied by the MCP client as an explicit tool argument. The local MCP server does not read arbitrary paths, open files itself, upload data or use a cloud parser. The client can read an operator-selected file and send its text only after the user permits that operation.

CSV examples in the repository: [recipes](../../apps/kitchen-margin-watch/sample-recipes.csv), [sales plan](../../apps/kitchen-demand-planner/sample-sales-plan.csv), [physical stock](../../apps/kitchen-demand-planner/sample-stock.csv), [supplier quotes](examples/supplier-quotes.example.csv).


### One-call kitchen procurement cycle

13. **`run_kitchen_procurement_cycle_from_csv`** — one local operation for the full chain: recipes + planned portions + manual physical stock → demand report → supplier quote comparison → unapproved purchase receipt → recipe margin report. It returns explicit stage status and verification results. It stops before quote evaluation when stock is incomplete, returns a Purchase Desk request when quotes are not supplied, and never approves or places an order.

The cycle uses the same three CSV inputs as the individual tools plus a supplier quote CSV containing offers for the reorder item IDs. The included [end-to-end supplier quote fixture](examples/kitchen-cycle-supplier-quotes.example.csv) covers tomatoes, rice and chicken. It deliberately omits olive oil, which is not being reordered in the sample forecast; the resulting menu report retains those recipe costs as missing rather than treating them as zero.


## Connect a client

Use the absolute path to this package's `server.mjs` file. Replace `/absolute/path/to/legion-mcp` with the actual clone directory.

### Claude Code

```bash
claude mcp add --transport stdio legion-operations-local node /absolute/path/to/legion-mcp/integrations/local-purchase-desk-mcp/server.mjs
```

### Cursor

Add to `~/.cursor/mcp.json` or the project `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "legion-operations-local": {
      "command": "node",
      "args": ["/absolute/path/to/legion-mcp/integrations/local-purchase-desk-mcp/server.mjs"]
    }
  }
}
```

### VS Code / GitHub Copilot

Add to the workspace `.vscode/mcp.json`:

```json
{
  "servers": {
    "legion-operations-local": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/legion-mcp/integrations/local-purchase-desk-mcp/server.mjs"]
    }
  }
}
```

Reload the MCP client and confirm it discovers all thirteen tools.

## Example workflow

### 1. Forecast ingredients

Call `calculate_kitchen_demand` with:
- `recipes`: structured recipe ingredient rows, including portion quantities and edible yield;
- `sales_plan`: one non-negative whole-number portion count per recipe;
- `stock`: physical on-hand and safety-stock counts, in compatible units;
- `safety_buffer_pct`: an explicit percentage buffer.

The [complete demand JSON input](examples/kitchen-demand-input.example.json) remains available for structured integrations. For direct CSV, call `calculate_kitchen_demand_from_csv` with the [recipe CSV](../../apps/kitchen-margin-watch/sample-recipes.csv), [portion forecast](../../apps/kitchen-demand-planner/sample-sales-plan.csv) and [stock count](../../apps/kitchen-demand-planner/sample-stock.csv) as explicit text arguments.

If even one required stock count is missing or dimensionally incompatible, the whole Purchase Desk request is blocked. No missing value is treated as zero.

### 2. Compare supplier offers

Use the returned `purchase_request` as the starting point for the Purchase Desk input. Supply an operator-provided quote CSV as `quotes_csv` to `evaluate_purchase_request_from_csv`, or use the normalized JSON input with `evaluate_purchase_request`.

The demand planner does not invent supplier prices. It returns an empty quote list until the operator/agent adds verified offers.

### 3. Create and verify the purchase evidence

Call `create_purchase_receipt` with the complete Purchase Desk input and a timestamp such as `2026-12-11T12:00:00.000Z`. Store the returned receipt in the client's approved local workflow.

Call `verify_purchase_receipt` whenever the receipt is reloaded or passed to another tool. Its digest detects modification and its engine recalculates the evaluation.

### 4. Connect supplier costs to menu decisions

Call `evaluate_kitchen_menu_from_csv` with the complete Purchase Desk receipt, explicit target margin settings and the operator's recipe/menu-price CSV. For structured integrations, `evaluate_kitchen_menu` accepts normalized JSON.

The [complete menu JSON input](examples/kitchen-menu-input.example.json) is ready to copy. The tool verifies the source receipt before deriving ingredient unit costs. Recipes with missing ingredient costs or incompatible dimensions return `MISSING_COSTS`; those values are not silently zeroed.

Use `create_kitchen_margin_report` to create a timestamped, digested record. Later, `verify_kitchen_margin_report` requires both the report and the original Purchase Desk receipt. It re-derives the cost snapshot from the source receipt and compares it with the report.

## Trust boundaries

- All computation is local in the MCP server process.
- The package makes no network requests and contains no telemetry.
- The server does not read arbitrary files or environment variables to build inputs. The client supplies structured JSON explicitly.
- The local MCP tools are annotated read-only, idempotent and non-destructive.
- Purchase Desk currency is currently EUR, GBP or USD with two-decimal minor-unit values.
- No FX, tax, VAT, GST or customs calculation is performed.
- Demand uses operator-entered recipe, portion and physical stock snapshots; there is no POS/ERP or live inventory connection.
- A missing or incompatible stock row blocks demand export.
- A missing ingredient cost blocks recipe cost completion.
- A recommendation is not an approval, purchase order, supplier verification or payment.
- SHA-256 verifies consistency of the supplied record, not supplier identity, origin, signature or the truth of the entered inputs.
- Keep the original supplier quote, stock-count evidence, purchase receipt, human approval and invoice records in your own process.

## Tests

```bash
npm test
```

The test suite drives the server through an in-process MCP client and a real stdio child process. It covers all thirteen tool schemas, direct CSV parsing, the complete one-call kitchen procurement cycle, its stock/quote stop states, unapproved receipts, source-linked margin reports, tampering and recalculation.
