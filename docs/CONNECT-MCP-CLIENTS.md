# Connect LEGION Agent Commerce to an MCP client

**Endpoint:** `https://legion-api.com/agent-commerce/mcp`  
**Transport:** Streamable HTTP  
**Authentication:** no API key or OAuth is required for the currently public endpoint.  
**Official MCP Registry:** [active listing, version 1.0.1](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest).  
**Tools currently exposed:** `list_offers`, `get_purchase_link`, `preview_delivery_promotion`, `promotion_evidence`, `compare_supplier_quotes`.

The server is remote: there is no package to install and no local process to run.

## Claude Code

Run:

```bash
claude mcp add --transport http legion-agent-commerce https://legion-api.com/agent-commerce/mcp
```

Check the connection:

```bash
claude mcp list
```

Open a Claude Code session and inspect the available LEGION tools before using them.

## Cursor

Add this entry to `~/.cursor/mcp.json` for all projects, or `.cursor/mcp.json` in one project:

```json
{
  "mcpServers": {
    "legion-agent-commerce": {
      "url": "https://legion-api.com/agent-commerce/mcp"
    }
  }
}
```

Save the file, open Cursor's **Customize → MCPs** panel, and enable the server. Review the discovered tool list before using it.

## Visual Studio Code with GitHub Copilot

Use the current Copilot MCP configuration, not the deprecated Local harness format.

For a workspace-shared configuration, add this to `.mcp.json` at the workspace root:

```json
{
  "mcpServers": {
    "legionAgentCommerce": {
      "type": "http",
      "url": "https://legion-api.com/agent-commerce/mcp",
      "tools": ["*"]
    }
  }
}
```

Or use **Chat: Open Customizations → MCP Servers → Add Server → HTTP** and enter the endpoint. Verify the tool call in the intended Copilot session; merely adding a config does not prove that the server is usable.

References: [VS Code MCP setup](https://code.visualstudio.com/docs/agent-customization/mcp-servers) · [VS Code MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).

## ChatGPT

Custom remote MCP connections are plan- and workspace-permission-dependent. OpenAI's current help documentation describes custom MCP server connections for Business and Enterprise/Edu workspaces; Pro supports a more limited read/fetch capability. Free accounts are not listed as supported for custom MCP server connections.

On an eligible workspace, an administrator or authorized developer can add a custom MCP server from **Plugins → Add custom MCP server**, enter the public endpoint above, select no authentication, then review the discovered tools. The server exposes more than read-only lookup tools, so administrators should review its complete tool list and permissions before enabling it.

Reference: [OpenAI — Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

## Free one-item quote comparison

Use the public demonstration before buying the offline batch kit:

- Demo: https://legion-api.com/agent-commerce/
- Product guide: https://github.com/zerogemo/legion-mcp/tree/main/products/procurement-quote-evidence
- Offline batch kit: €7 one-time before applicable taxes: https://payhip.com/b/SGMY7

The MCP demo is a separate public service. The paid kit adds local offline batch processing for up to 100 requested line items and 15 supplier offers per line.

## Scope and safety

- The endpoint does not require credentials for its public tools at the time this guide was checked.
- It does not authenticate supplier identities, discover suppliers, contact them, place purchase orders, or execute payments.
- `get_purchase_link` returns the hosted Payhip checkout link for the €7 kit. The customer completes payment on Payhip; the MCP server does not process payments. The live offer reports tax calculation at checkout and machine payment disabled.
- Supplier quote data is user-provided. Do not send sensitive procurement information unless the operator has approved that data flow.
- SHA-256 validates file integrity, not the identity or origin of a supplier.
- Review tool descriptions and client approval prompts before calling any tool that could create or alter records in another system.

## Protocol smoke test

After connecting, check that the server initializes and that `tools/list` returns the five tool names above. Then use the public one-item example with `compare_supplier_quotes`. A successful connection only proves protocol reachability; it does not prove that a purchase happened or that a supplier quotation is authentic.
