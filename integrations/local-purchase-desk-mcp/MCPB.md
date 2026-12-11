# LEGION Operations Local — MCPB Desktop Extension

LEGION Operations Local is a portable MCP server for private procurement and kitchen workflows.

It bundles the existing LEGION engines into a local stdio server with twelve tools:

- Supplier quote evaluation and purchase-decision receipts.
- Receipt integrity and recalculation verification.
- Kitchen demand forecasting from recipes, portions and a manual physical-stock snapshot.
- Fail-closed stock completeness checks.
- Recipe, portion-cost and food-cost analysis from verified purchase receipts.
- Margin reports linked back to their original purchase receipt.
- Direct CSV ingestion for recipe forecasts, physical stock, supplier quotes and recipe/menu costing (CSV is passed as explicit text input; the server does not read arbitrary file paths).

## One-click installation in Claude Desktop

The release pipeline builds a portable `.mcpb` bundle and publishes it as a GitHub Release asset.

1. Download [LEGION Operations Local v0.2.0](https://github.com/zerogemo/legion-mcp/releases/download/legion-operations-v0.2.0/legion-operations-local-v0.2.0.mcpb). [Verify the SHA-256 checksum](https://github.com/zerogemo/legion-mcp/releases/download/legion-operations-v0.2.0/legion-operations-local-v0.2.0.mcpb.sha256) before installing.
2. Open Claude Desktop.
3. Go to **Settings → Desktop app → Manage** next to Extensions.
4. Open **Advanced settings → Install Extension…**.
5. Select the downloaded `.mcpb` file and complete installation.

The extension uses the Node runtime provided by compatible desktop clients. The MCPB bundle includes the local server and its pinned runtime dependencies.

## Official MCP Registry

The active official record is [`io.github.zerogemo/legion-operations-local@0.2.0`](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.zerogemo%2Flegion-operations-local&version=0.2.0). It references the same GitHub Release MCPB and its SHA-256 digest. The repository tracks the published metadata in [`registry/legion-operations-local-0.2.0.server.json`](../../registry/legion-operations-local-0.2.0.server.json). A [daily check](../../scripts/check_local_operations_registry.py) compares the registry, release, manifest and checksum.

## Other MCP clients

The same package remains installable from source through stdio. Follow [the source installation guide](README.md) for Claude Code, Cursor and VS Code configurations.

## Local data boundary

- No cloud connection is made by this local MCP server.
- Supplier quotes, recipe inputs, stock counts and generated reports stay in the local client/server process.
- The package does not read arbitrary paths or environment variables to collect inputs.
- It does not create purchase orders, contact suppliers, approve purchases or execute payments.
- Unknown freight, fees, tax, duty, stock or ingredient costs are not silently replaced by zero.
- SHA-256 detects changes to a supplied report; it does not prove supplier identity, source authenticity or approval authority.

## Version and verification

- MCP server: `legion-operations-local`
- MCPB manifest: version `0.3`
- Package version: `0.2.0`.
- Release: [GitHub Release `legion-operations-v0.2.0`](https://github.com/zerogemo/legion-mcp/releases/tag/legion-operations-v0.2.0).
- Official registry status at publication: `active`, `isLatest=true`.
- The CI workflow validates the MCPB manifest, builds the bundle, unpacks it, discovers all nine tools using a real MCP stdio client and runs both complete and fail-closed kitchen-demand examples.
- Official MCP Registry metadata includes the MCPB file SHA-256 so compatible clients can check the downloaded artifact's integrity.

[Source repository](https://github.com/zerogemo/legion-mcp) · [Local server guide](https://github.com/zerogemo/legion-mcp/tree/main/integrations/local-purchase-desk-mcp) · [MCPB release workflow](https://github.com/zerogemo/legion-mcp/actions/workflows/release-local-operations-mcpb.yml)
