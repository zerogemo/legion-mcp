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
const recipesCsv = await readFile(join(repoRoot, "apps/kitchen-margin-watch/sample-recipes.csv"), "utf8");
const salesPlanCsv = await readFile(join(repoRoot, "apps/kitchen-demand-planner/sample-sales-plan.csv"), "utf8");
const stockCsv = await readFile(join(repoRoot, "apps/kitchen-demand-planner/sample-stock.csv"), "utf8");
const cycleQuotesCsv = await readFile(join(packageRoot, "examples/kitchen-cycle-supplier-quotes.example.csv"), "utf8");
const cycleQuotesCsv = await readFile(join(packageRoot, "examples/kitchen-cycle-supplier-quotes.example.csv"), "utf8");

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
  assert.equal(tools.length, 13);
  assert.ok(tools.some((tool) => tool.name === "verify_kitchen_margin_report"));
  assert.ok(tools.some((tool) => tool.name === "calculate_kitchen_demand"));
  assert.ok(tools.some((tool) => tool.name === "calculate_kitchen_demand_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "evaluate_purchase_request_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "evaluate_kitchen_menu_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "run_kitchen_procurement_cycle_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "run_kitchen_procurement_cycle_from_csv"));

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

  const csvResult = await client.callTool({
    name: "calculate_kitchen_demand_from_csv",
    arguments: {
      input: {
        as_of: input.as_of,
        currency: input.currency,
        tax_basis: input.tax_basis,
        request_id: "MCPB-CSV-SMOKE-01",
        budget_minor: input.budget_minor,
        approval_threshold_minor: input.approval_threshold_minor,
        min_comparable_quotes: input.min_comparable_quotes,
        max_delivery_days: input.max_delivery_days,
        allowed_suppliers: input.allowed_suppliers,
        safety_buffer_pct: input.safety_buffer_pct,
        recipes_csv: recipesCsv,
        sales_plan_csv: salesPlanCsv,
        stock_csv: stockCsv
      }
    }
  });
  assert.equal(csvResult.isError, undefined, JSON.stringify(csvResult));
  assert.equal(csvResult.structuredContent.calculation.status, "REORDER_REQUIRED");
  assert.ok(csvResult.structuredContent.calculation.purchase_request);

  const cycleResult = await client.callTool({
    name: "run_kitchen_procurement_cycle_from_csv",
    arguments: {
      input: {
        as_of: "2026-12-11",
        request_id: "MCPB-KITCHEN-CYCLE-01",
        currency: "EUR",
        tax_basis: "ex_vat",
        budget_minor: 20000,
        approval_threshold_minor: 8000,
        min_comparable_quotes: 2,
        max_delivery_days: 7,
        allowed_suppliers: ["FreshFoods", "KitchenSupply"],
        safety_buffer_pct: 5,
        target_food_cost_pct: 30,
        price_rounding_minor: 5,
        created_at: "2026-12-11T12:00:00.000Z",
        recipes_csv: recipesCsv,
        sales_plan_csv: salesPlanCsv,
        stock_csv: stockCsv,
        quotes_csv: cycleQuotesCsv
      }
    }
  });
  assert.equal(cycleResult.isError, undefined, JSON.stringify(cycleResult));
  assert.equal(cycleResult.structuredContent.status, "READY_FOR_HUMAN_REVIEW");
  assert.equal(cycleResult.structuredContent.purchase.receipt.approval, null);
  assert.equal(cycleResult.structuredContent.menu.verification.valid, true);
  assert.equal(cycleResult.structuredContent.human_gate.purchase_order_created, false);

  console.log("MCPB stdio smoke test PASS: 13 tools discovered; JSON and CSV demand hand-offs work; full procurement cycle verified; missing stock blocks hand-off.");
} finally {
  await client.close();
}
