# n8n integration — LEGION Agent Commerce

Use n8n's built-in **MCP Client** node to call the public LEGION supplier-quote comparison tool from a workflow.

**MCP endpoint:** `https://legion-api.com/agent-commerce/mcp`  
**Transport:** Streamable HTTP  
**Authentication:** None for the current public endpoint  
**Tool:** `compare_supplier_quotes`

Official n8n reference: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.mcpClient/

## Recommended workflow

1. **Trigger** — Manual Trigger for testing; replace with a controlled business event when ready.
2. **Prepare request** — Set / Code node creates one `request` object from supplier quote inputs.
3. **MCP Client** — Configure the endpoint and select `compare_supplier_quotes`.
4. **Inspect result** — Parse `structuredContent` when available; retain the raw response and request.
5. **Human review** — Route the comparison to a person. Never convert a lowest-price result into an automatic purchase.

## MCP Client node configuration

| Setting | Value |
|---|---|
| Server Transport | Streamable HTTP |
| MCP Endpoint URL | `https://legion-api.com/agent-commerce/mcp` |
| Authentication | None |
| Tool | `compare_supplier_quotes` |
| Input Mode | JSON |

The node fetches the available tools from the endpoint. Use JSON mode because the tool accepts a nested request object:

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
    "quotes": [
      {
        "quote_id": "offer-a",
        "item_id": "paper-case",
        "delivery_zone": "nicosia",
        "currency": "EUR",
        "tax_basis": "net",
        "units_per_pack": 10,
        "price_per_pack_minor": 800,
        "shipping_minor": 1200,
        "other_fees_minor": 0,
        "available_packs": 15,
        "delivery_days": 3,
        "valid_through": "2026-12-08"
      },
      {
        "quote_id": "offer-b",
        "item_id": "paper-case",
        "delivery_zone": "nicosia",
        "currency": "EUR",
        "tax_basis": "net",
        "units_per_pack": 12,
        "price_per_pack_minor": 725,
        "shipping_minor": 3000,
        "other_fees_minor": 0,
        "available_packs": 10,
        "delivery_days": 2,
        "valid_through": "2026-12-20"
      },
      {
        "quote_id": "offer-c",
        "item_id": "paper-case",
        "delivery_zone": "nicosia",
        "currency": "EUR",
        "tax_basis": "net",
        "units_per_pack": 10,
        "price_per_pack_minor": 700,
        "shipping_minor": null,
        "other_fees_minor": 0,
        "available_packs": 25,
        "delivery_days": 2,
        "valid_through": "2026-12-20"
      }
    ]
  }
}
```

This is the public fictional example, deliberately dated 2026-12-08 so its quote-expiry behavior remains reproducible. It is not a current supplier quotation. The matching public result is stored at https://legion-api.com/agent-commerce/quote-result-example.json.

## Expected example

For the fictional input:
- `offer-a`: 100 units; €92.00 landed.
- `offer-b`: 108 units; €95.25 landed.
- `offer-c`: excluded because shipping is unknown.
- Lowest comparable quote: `offer-a`.

Money values use integer minor units: `9200` means EUR 92.00. The request must use one currency and tax basis. The tool does not convert currency or calculate VAT/customs.

## Important n8n node distinction

Use the regular **MCP Client** node for a deterministic workflow step. n8n documents Streamable HTTP support and a selectable tool/input mode for this node.

The separate **MCP Client Tool** node (used as an AI Agent tool) has had version-specific transport/UI inconsistencies reported. Do not assume it exposes the same Streamable HTTP options in every n8n version. Verify the actual node version in your instance before choosing it.

## Data handling and approval

The public endpoint receives the request content. Use fictional or non-sensitive supplier inputs in the public demo. For confidential quotes, process them locally with LEGION Purchase Desk or the offline batch kit.

The result is a calculation recommendation, not supplier authentication, a purchase order, approval, or payment. Preserve the request and raw result. Require human verification of supplier source, current validity, freight, tax basis, and delivery terms before any order is placed.

The endpoint does not contact suppliers, create purchase orders, or execute payments.

## Reproduce the public protocol check

From the repository root, with Python 3.10+ and curl installed:

```bash
python3 products/procurement-quote-evidence/try-public-demo.py
```

The script initializes an MCP session, discovers the five tools, checks the public offer catalog and runs the fictional comparison against its published SHA-256 example. It does not send private procurement data.
