# LEGION Agent Commerce — client and automation integration pack

Remote Streamable HTTP endpoint:

`https://legion-api.com/agent-commerce/mcp`

No credentials are required by the currently public endpoint. The service exposes five tools:
- `list_offers`
- `get_purchase_link`
- `preview_delivery_promotion`
- `promotion_evidence`
- `compare_supplier_quotes`

The live tool list is checked by the repository's [public protocol smoke test](../products/procurement-quote-evidence/try-public-demo.py). The integration is published as `io.github.zerogemo/legion-agent-commerce@1.0.1` in the Official MCP Registry.

## Client configuration examples

### Claude Code

```bash
claude mcp add --transport http legion-agent-commerce https://legion-api.com/agent-commerce/mcp
```

### Cursor

`.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "legion-agent-commerce": {
      "url": "https://legion-api.com/agent-commerce/mcp"
    }
  }
}
```

### Visual Studio Code / GitHub Copilot

Workspace `.mcp.json`:

```json
{
  "servers": {
    "legion-agent-commerce": {
      "type": "http",
      "url": "https://legion-api.com/agent-commerce/mcp"
    }
  }
}
```

Check the exact MCP configuration schema supported by your installed client version before saving. Configuration acceptance alone does not prove a successful tool call.

### Local Purchase Desk stdio server

For confidential supplier and kitchen workflows, use the [local LEGION Operations MCP server](../local-purchase-desk-mcp/README.md). It keeps inputs on the same machine and exposes nine tools: demand forecasting, demand report creation/verification, quote evaluation, purchase receipt creation/verification, menu costing and margin report creation/verification. Complete JSON examples: [kitchen demand](../local-purchase-desk-mcp/examples/kitchen-demand-input.example.json) and [menu costing](../local-purchase-desk-mcp/examples/kitchen-menu-input.example.json).

## n8n

Use n8n's built-in MCP Client node. See [the full n8n guide](../n8n/README.md).

## Tool request contract

The comparison tool accepts a nested `request` field. The canonical public sample is available at:

- [Request JSON](https://legion-api.com/agent-commerce/quote-example.json)
- [Expected response](https://legion-api.com/agent-commerce/quote-result-example.json)

Example input (abbreviated):

```json
{
  "request": {
    "item_id": "paper-case",
    "delivery_zone": "nicosia",
    "quantity": 100,
    "currency": "EUR",
    "tax_basis": "net",
    "max_delivery_days": 5,
    "decision_date": "2026-12-08",
    "quotes": []
  }
}
```

Use the complete public request when testing; an empty quotes array is not a useful comparison.

## Confidentiality and control

- Public MCP calls transmit the request to LEGION's hosted endpoint. Use only synthetic or approved non-sensitive information.
- Confidential quotes should be processed locally using Purchase Desk or the offline batch CLI.
- Unknown costs stay unknown and may cause a quote to be excluded.
- Do not silently add an FX rate, tax estimate, delivery cost or stock value.
- A comparison is not an approval, supplier identity check, purchase order or payment.
- Human review and explicit authorization remain required.

## Support and verification

- [Public demo](https://legion-api.com/agent-commerce/)
- [Product guide](../products/procurement-quote-evidence/README.md)
- [English client setup guide](../docs/CONNECT-MCP-CLIENTS.md)
- [French client setup guide](../docs/CONNECT-MCP-CLIENTS-FR.md)
- [Official MCP Registry record](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest)
