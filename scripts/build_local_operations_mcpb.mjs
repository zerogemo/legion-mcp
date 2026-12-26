#!/usr/bin/env node
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputArg = process.argv[2] || "dist/mcpb";
const bundleRoot = resolve(repoRoot, outputArg);
const packageRoot = join(repoRoot, "integrations/local-purchase-desk-mcp");

const runtimePackage = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8"));
const toolsSource = await readFile(join(packageRoot, "tools.mjs"), "utf8");

const toolDescriptions = [
  ["evaluate_purchase_request", "Evaluate local supplier quotes, landed costs, pack quantities, stock and purchasing policy. Unknown material inputs are excluded, not treated as zero."],
  ["create_purchase_receipt", "Create a deterministic, SHA-256 digested purchase decision receipt. A caller-supplied timestamp is required; approval remains null."],
  ["verify_purchase_receipt", "Verify purchase receipt integrity and independently recalculate the embedded purchase decision."],
  ["calculate_kitchen_demand", "Forecast ingredient demand from recipes, planned portions and physical stock. Missing or incompatible stock blocks the whole Purchase Desk hand-off."],
  ["create_kitchen_demand_report", "Create a timestamped, SHA-256 digested kitchen demand report."],
  ["verify_kitchen_demand_report", "Verify kitchen demand report integrity and independently recalculate its input."],
  ["evaluate_kitchen_menu", "Derive ingredient costs from a verified purchase receipt and calculate recipe portion costs, food-cost percentages and target menu prices."],
  ["create_kitchen_margin_report", "Create a timestamped, SHA-256 digested kitchen margin report linked to a verified purchase receipt."],
  ["verify_kitchen_margin_report", "Verify a kitchen margin report and independently derive its cost snapshot from the original purchase receipt."],
  ["calculate_kitchen_demand_from_csv", "Parse recipe, sales-plan and physical-stock CSV text locally, then calculate fail-closed kitchen demand."],
  ["evaluate_purchase_request_from_csv", "Parse supplier quote CSV text locally and evaluate comparable landed costs, preserving unknown freight and fees."],
  ["evaluate_kitchen_menu_from_csv", "Parse recipe and menu-price CSV text locally, then evaluate portion costs and food-cost targets from a verified purchase receipt."],
  ["run_kitchen_procurement_cycle_from_csv", "Run one local recipe-to-demand-to-quote-to-receipt-to-margin cycle from CSV, stopping on incomplete stock and retaining human approval."]
];

const manifest = {
  manifest_version: "0.3",
  name: "legion-operations-local",
  display_name: "LEGION Operations Local",
  version: runtimePackage.version,
  description: "Local procurement and kitchen operations for MCP-compatible AI clients.",
  long_description: "A local-only MCP server for supplier quote evaluation, purchase decision receipts, kitchen demand forecasts, physical-stock gates, recipe margin evidence and one-call kitchen procurement orchestration. CSV input is provided by the MCP client. All processing remains on the user's computer. The server makes no network requests and cannot approve or place purchases.",
  author: {
    name: "LEGION"
  },
  repository: {
    type: "git",
    url: "https://github.com/zerogemo/legion-mcp"
  },
  homepage: "https://github.com/zerogemo/legion-mcp",
  documentation: "https://github.com/zerogemo/legion-mcp/tree/main/integrations/local-purchase-desk-mcp",
  support: "https://github.com/zerogemo/legion-mcp/issues",
  server: {
    type: "node",
    entry_point: "server/integrations/local-purchase-desk-mcp/server.mjs",
    mcp_config: {
      command: "node",
      args: ["${__dirname}/server/integrations/local-purchase-desk-mcp/server.mjs"]
    }
  },
  tools: toolDescriptions.map(([name, description]) => ({ name, description })),
  tools_generated: false,
  keywords: [
    "procurement",
    "supplier-quotes",
    "kitchen",
    "restaurant",
    "inventory",
    "food-cost",
    "recipe-costing",
    "forecast-to-purchase",
    "food-cost",
    "operations",
    "MCP"
  ],
  compatibility: {
    platforms: ["darwin", "win32", "linux"],
    runtimes: {
      node: ">=20.0.0"
    }
  }
};

await rm(bundleRoot, { recursive: true, force: true });
await mkdir(bundleRoot, { recursive: true });

const packageJson = {
  name: "legion-operations-local-mcp-runtime",
  version: runtimePackage.version,
  private: true,
  type: "module",
  description: "Bundled runtime dependencies for LEGION Operations Local MCP.",
  engines: {
    node: ">=20"
  },
  dependencies: runtimePackage.dependencies
};

await writeFile(join(bundleRoot, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
await writeFile(join(bundleRoot, "package.json"), JSON.stringify(packageJson, null, 2) + "\n");
await cp(
  join(packageRoot, "runtime-package-lock.json"),
  join(bundleRoot, "package-lock.json")
);

const serverFiles = [
  ["integrations/local-purchase-desk-mcp/server.mjs", "server/integrations/local-purchase-desk-mcp/server.mjs"],
  ["integrations/local-purchase-desk-mcp/tools.mjs", "server/integrations/local-purchase-desk-mcp/tools.mjs"],
  ["apps/purchase-desk/engine.mjs", "server/apps/purchase-desk/engine.mjs"],
  ["apps/kitchen-demand-planner/engine.mjs", "server/apps/kitchen-demand-planner/engine.mjs"],
  ["apps/kitchen-margin-watch/engine.mjs", "server/apps/kitchen-margin-watch/engine.mjs"],
  ["apps/purchase-desk/csv.mjs", "server/apps/purchase-desk/csv.mjs"],
  ["apps/kitchen-demand-planner/csv.mjs", "server/apps/kitchen-demand-planner/csv.mjs"],
  ["apps/kitchen-margin-watch/recipe-csv.mjs", "server/apps/kitchen-margin-watch/recipe-csv.mjs"]
];

for (const [source, destination] of serverFiles) {
  const fullDestination = join(bundleRoot, destination);
  await mkdir(dirname(fullDestination), { recursive: true });
  await cp(join(repoRoot, source), fullDestination);
}

await cp(
  join(packageRoot, "README.md"),
  join(bundleRoot, "README.md")
);

const copiedTools = await readFile(
  join(bundleRoot, "server/integrations/local-purchase-desk-mcp/tools.mjs"),
  "utf8"
);
for (const [name] of toolDescriptions) {
  if (!copiedTools.includes(`"${name}"`)) {
    throw new Error(`The MCPB manifest lists a tool missing from tools.mjs: ${name}`);
  }
}

console.log(JSON.stringify({
  bundle_root: bundleRoot,
  version: runtimePackage.version,
  tool_count: manifest.tools.length,
  runtime_dependencies: Object.keys(runtimePackage.dependencies),
  copied_files: serverFiles.map(([source, destination]) => destination),
  manifest: "manifest.json"
}, null, 2));
