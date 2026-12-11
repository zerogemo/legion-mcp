# LEGION Purchase Desk — Local MCP Server

A local stdio MCP server that brings the existing LEGION Purchase Desk calculation engine into Claude Code, Cursor, VS Code and other MCP-compatible clients.

**The supplier quotes stay on your machine.** This package imports the existing Purchase Desk engine directly. It does not call the remote LEGION endpoint, send quote data to a server, write a purchase order, approve a purchase, contact suppliers or execute payment.

## Requirements

- Node.js 20 or later.
- An MCP-compatible client.
- This repository cloned locally.

## Install and run

From the repository root:

```bash
cd integrations/local-purchase-desk-mcp
npm install
npm start
```

The server uses stdio. When started by an MCP client, it reserves stdout for the MCP protocol and does not print operational messages there.

## Available tools

### `evaluate_purchase_request`

Accepts a `legion-purchase-desk-input/1` object and returns a deterministic comparison:
- pack sizes, minimums and increments;
- goods, known shipping and fees;
- stock and delivery gates;
- explicit exclusion reasons;
- budget and approval policy status.

Unknown shipping, fees, stock or delivery inputs do not become zero. An offer with missing mandatory comparison data is excluded. No FX, VAT or customs calculation is performed.

### `create_purchase_receipt`

Accepts the same input plus an explicit `created_at` ISO 8601 timestamp with timezone. Returns a `legion-purchase-decision/1` receipt and SHA-256 digest. The explicit timestamp makes repeated calls with the same input reproducible.

The receipt's `approval` field is always `null`. This server cannot create an approval or impersonate an approver. It does not write the receipt to disk; save it through your chosen MCP client or workflow if you need persistence.

### `verify_purchase_receipt`

Checks the receipt digest and independently recalculates the evaluation from the embedded request. It returns separate integrity and recalculation states.

A valid SHA-256 digest is not proof of supplier identity, quote origin, document authenticity, signer identity or purchasing authority.

## Connect a client

Use the absolute path to this package's `server.mjs` file.

### Claude Code

```bash
claude mcp add --transport stdio legion-purchase-desk -- node /absolute/path/to/legion-mcp/integrations/local-purchase-desk-mcp/server.mjs
```

### Cursor

Add to `~/.cursor/mcp.json` or the project `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "legion-purchase-desk": {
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
    "legion-purchase-desk": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/legion-mcp/integrations/local-purchase-desk-mcp/server.mjs"]
    }
  }
}
```

Restart or reload the MCP client and confirm it discovers the three tools.

## Example request

The complete fictional input contract is at `../../apps/purchase-desk/sample-input.json`. Use the same JSON object as the `input` argument:

```json
{
  "input": {
    "contract": "legion-purchase-desk-input/1",
    "as_of": "2026-12-11",
    "request": {
      "id": "REQ-LOCAL-001",
      "currency": "EUR",
      "tax_basis": "ex_vat",
      "budget_minor": 18000,
      "approval_threshold_minor": 10000,
      "min_comparable_quotes": 2,
      "max_delivery_days": 7,
      "allowed_suppliers": ["FreshFoods", "KitchenSupply"]
    },
    "items": [
      { "id": "RICE-20", "description": "Rice", "quantity": 20, "unit": "kg" }
    ],
    "quotes": []
  }
}
```

The abbreviated example above is structural only; populate `quotes` before expecting a comparable result. For a full working example, use the repository sample file.

## Data handling and trust boundaries

- All computation is local in the MCP server process.
- The package makes no network requests and contains no telemetry.
- The server does not read arbitrary files or environment variables to build quote data.
- The MCP client supplies the request JSON explicitly.
- Tool annotations mark all three operations read-only, idempotent and non-destructive.
- Currency is currently EUR, GBP or USD with two-decimal minor-unit values.
- No tax or FX conversion is carried out.
- A comparison is a recommendation under entered inputs, not an order or approval.
- Users remain responsible for verifying original supplier quotes and approving any purchase in their existing process.

## Tests

```bash
npm test
```

The test suite drives the server through an in-process MCP client and a real stdio child process. It covers the live tool schemas, fail-closed exclusions, deterministic receipt generation, digest verification, tampering and malformed requests.
