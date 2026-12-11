# LEGION Operations Local — MCPB Desktop Extension

LEGION Operations Local is a portable MCP server for private procurement and kitchen workflows.

It bundles the existing LEGION engines into a local stdio server with nine tools:

- Supplier quote evaluation and purchase-decision receipts.
- Receipt integrity and recalculation verification.
- Kitchen demand forecasting from recipes, portions and a manual physical-stock snapshot.
- Fail-closed stock completeness checks.
- Recipe, portion-cost and food-cost analysis from verified purchase receipts.
- Margin reports linked back to their original purchase receipt.

## One-click installation in Claude Desktop

The release pipeline builds a portable `.mcpb` bundle and publishes it as a GitHub Release asset.

1. Download the [latest LEGION Operations Local MCPB release](https://github.com/zerogemo/legion-mcp/releases?q=legion-operations).
2. Open Claude Desktop.
3. Go to **Settings → Desktop app → Manage** next to Extensions.
4. Open **Advanced settings → Install Extension…**.
5. Select the downloaded `.mcpb` file and complete installation.

The extension uses the Node runtime provided by compatible desktop clients. The MCPB bundle includes the local server and its pinned runtime dependencies.

## Other MCP clients

The same package remains installable from source through stdio. Follow [the source installation guide](README.md) for Claude Code, Cursor and VS Code configurations.

## Local data boundary

- No cloud connection is made by this local MCP server.
- Supplier quotes, recipe inputs, stock counts and generated reports stay in the local client/server process.
- The package does not read arbitrary paths or environment variables to collect inputs.
- It does not create purchase orders, contact suppliers, approve purchases or execute payments.
- Unknown freight, fees, tax, duty, stock or ingredient costs are not silently replaced by zero.
- SHA-256 detects changes to a supplied report; it does not prove supplier identity, source authenticity or approval authority.

## Automated build and publication

The repository's [MCPB release workflow](../../.github/workflows/release-local-operations-mcpb.yml) validates the source tests, assembles the extension, validates the manifest, unpacks and starts the exact bundle over stdio, then generates Official MCP Registry metadata with a SHA-256 digest. On pushes to `main`, it creates a GitHub Release and publishes the versioned record using GitHub Actions OIDC.

## Version and verification

- MCP server: `legion-operations-local`
- MCPB manifest: version `0.3`
- Package version: read from the package manifest and release tag.
- The CI workflow validates the MCPB manifest, builds the bundle, unpacks it, discovers all nine tools using a real MCP stdio client and runs both complete and fail-closed kitchen-demand examples.
- Official MCP Registry metadata includes the MCPB file SHA-256 so compatible clients can check the downloaded artifact's integrity.

[Source repository](https://github.com/zerogemo/legion-mcp) · [Local server guide](https://github.com/zerogemo/legion-mcp/tree/main/integrations/local-purchase-desk-mcp) · [MCPB release workflow](https://github.com/zerogemo/legion-mcp/actions/workflows/release-local-operations-mcpb.yml)
