import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..");
const repoRoot = resolve(packageRoot, "../..");
const bundleRoot = resolve(process.argv[2] || "");

if (!process.argv[2]) throw new Error("Usage: node test/mcpb-smoke.mjs <unpacked-mcpb-directory>");

const input = JSON.parse(await readFile(
  join(packageRoot, "examples/kitchen-demand-input.example.json"),
  "utf8"
));

const client = new Client(
  { name: "legion-mcpb-smoke-test", version: "1.0.0" },
  { versionNegotiation: { mode: "auto" } }
);

const serverEntry = join(
  bundleRoot,
  "server/integrations/local-purchase-desk-mcp/server.mjs"
);

try {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    cwd: repoRoot
  });
  await client.connect(transport);

  const { tools } = await client.listTools();
  assert.equal(tools.length, 9);
  assert.ok(tools.some((tool) => tool.name === "verify_kitchen_margin_report"));
  assert.ok(tools.some((tool) => tool.name === "calculate_kitchen_demand"));

  const result = await client.callTool({
    name: "calculate_kitchen_demand",
    arguments: { input }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.status, "REORDER_REQUIRED");
  assert.ok(result.structuredContent.purchase_request);

  const incomplete = {
    ...input,
    stock: input.stock.filter((line) => line.ingredient_id !== "CHICKEN-01")
  };
  const blocked = await client.callTool({
    name: "calculate_kitchen_demand",
    arguments: { input: incomplete }
  });

  assert.equal(blocked.isError, undefined, JSON.stringify(blocked));
  assert.equal(blocked.structuredContent.status, "INCOMPLETE_STOCK");
  assert.equal(blocked.structuredContent.purchase_request, null);

  console.log("MCPB stdio smoke test PASS: 9 tools discovered; demand hand-off works; unknown stock blocks hand-off.");
} finally {
  await client.close();
}
