import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createMcpHandler } from "@modelcontextprotocol/server";

import { parseRecipeCsv } from "../../../apps/kitchen-margin-watch/recipe-csv.mjs";
import {
  parseSalesPlanCsv,
  parseStockCsv
} from "../../../apps/kitchen-demand-planner/csv.mjs";
import { createServer } from "../server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..");
const repoRoot = resolve(packageRoot, "../..");

const sampleInput = JSON.parse(await readFile(
  join(repoRoot, "apps/purchase-desk/sample-input.json"),
  "utf8"
));
const recipeText = await readFile(join(repoRoot, "apps/kitchen-margin-watch/sample-recipes.csv"), "utf8");
const salesPlanText = await readFile(join(repoRoot, "apps/kitchen-demand-planner/sample-sales-plan.csv"), "utf8");
const stockText = await readFile(join(repoRoot, "apps/kitchen-demand-planner/sample-stock.csv"), "utf8");
const supplierQuotesCsv = await readFile(
  join(packageRoot, "examples/supplier-quotes.example.csv"),
  "utf8"
);
const kitchenCycleQuotesCsv = await readFile(
  join(packageRoot, "examples/kitchen-cycle-supplier-quotes.example.csv"),
  "utf8"
);
const parsedRecipes = parseRecipeCsv(recipeText);
const demandRecipes = parsedRecipes.map(({ recipe_id, recipe_name, ingredients }) => ({
  recipe_id,
  recipe_name,
  ingredients
}));
const demandSalesPlan = parseSalesPlanCsv(
  await readFile(join(repoRoot, "apps/kitchen-demand-planner/sample-sales-plan.csv"), "utf8"),
  demandRecipes
);
const demandStock = parseStockCsv(
  await readFile(join(repoRoot, "apps/kitchen-demand-planner/sample-stock.csv"), "utf8"),
  demandRecipes
);

const demandInput = {
  contract: "legion-kitchen-demand/1",
  as_of: "2026-12-11",
  currency: "EUR",
  tax_basis: "ex_vat",
  request_id: "LOCAL-DEMAND-TEST-01",
  budget_minor: null,
  approval_threshold_minor: null,
  min_comparable_quotes: 2,
  max_delivery_days: null,
  allowed_suppliers: [],
  safety_buffer_pct: 5,
  recipes: demandRecipes,
  sales_plan: demandSalesPlan,
  stock: demandStock
};

const menuInput = {
  contract: "legion-kitchen-margin/1",
  as_of: "2026-12-11",
  currency: "EUR",
  target_food_cost_pct: 30,
  price_rounding_minor: 5,
  recipes: parsedRecipes.map(({ recipe_id, recipe_name, menu_price_minor, ingredients }) => ({
    recipe_id,
    recipe_name,
    menu_price_minor,
    ingredients
  }))
};

let handler;
let httpClient;
let stdioClient;

before(async () => {
  handler = createMcpHandler(createServer);
  const transport = new StreamableHTTPClientTransport(
    new URL("http://legion-local.test/mcp"),
    {
      fetch: (url, init) => handler.fetch(new Request(url, init))
    }
  );
  httpClient = new Client(
    { name: "legion-local-mcp-tests", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } }
  );
  await httpClient.connect(transport);
});

after(async () => {
  if (httpClient) await httpClient.close();
  if (handler) await handler.close();
  if (stdioClient) await stdioClient.close();
});

test("advertises all thirteen local, idempotent and non-destructive tools", async () => {
  const { tools } = await httpClient.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    [
      "calculate_kitchen_demand",
      "calculate_kitchen_demand_from_csv",
      "create_kitchen_demand_report",
      "create_kitchen_margin_report",
      "create_purchase_receipt",
      "evaluate_kitchen_menu",
      "evaluate_kitchen_menu_from_csv",
      "evaluate_purchase_request",
      "evaluate_purchase_request_from_csv",
      "verify_kitchen_demand_report",
      "verify_kitchen_margin_report",
      "run_kitchen_procurement_cycle_from_csv",
      "verify_purchase_receipt"
    ].sort()
  );
  for (const tool of tools) {
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.equal(tool.annotations?.idempotentHint, true);
    assert.equal(tool.annotations?.destructiveHint, false);
    assert.equal(tool.annotations?.openWorldHint, false);
  }
});

test("evaluates Purchase Desk quotes and fails closed on unknown shipping", async () => {
  const result = await httpClient.callTool({
    name: "evaluate_purchase_request",
    arguments: { input: sampleInput }
  });

  assert.equal(result.isError, undefined);
  const evaluation = result.structuredContent;
  assert.equal(evaluation.contract, "legion-purchase-decision/1");
  assert.equal(evaluation.policy_status, "APPROVAL_REQUIRED");
  assert.equal(evaluation.lines.length, 3);

  const tomatoes = evaluation.lines.find((line) => line.item_id === "TOM-10");
  assert.equal(tomatoes.selected.quote_id, "TOM-B");
  assert.ok(tomatoes.excluded.some((quote) =>
    quote.quote_id === "TOM-C" && quote.reason === "UNKNOWN_SHIPPING_COST"
  ));
});

test("creates a deterministic Purchase Desk receipt with no approval, then verifies it", async () => {
  const createdAt = "2026-12-11T12:00:00.000Z";
  const first = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: { input: sampleInput, created_at: createdAt }
  });
  const second = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: { input: sampleInput, created_at: createdAt }
  });

  assert.equal(first.isError, undefined);
  assert.equal(first.structuredContent.digest, second.structuredContent.digest);
  assert.equal(first.structuredContent.approval, null);

  const verified = await httpClient.callTool({
    name: "verify_purchase_receipt",
    arguments: { receipt: first.structuredContent }
  });
  assert.equal(verified.structuredContent.valid, true);
  assert.equal(verified.structuredContent.integrity_valid, true);
  assert.equal(verified.structuredContent.recalculation_matches, true);
});

test("detects a tampered Purchase Desk receipt", async () => {
  const receipt = {
    contract: "legion-purchase-decision/1",
    created_at: "2026-12-11T12:00:00.000Z",
    input: sampleInput,
    evaluation: { forged: true },
    approval: null,
    digest: "0".repeat(64)
  };

  const result = await httpClient.callTool({
    name: "verify_purchase_receipt",
    arguments: { receipt }
  });
  assert.equal(result.structuredContent.valid, false);
  assert.equal(result.structuredContent.integrity_valid, false);
});

test("rejects malformed or out-of-contract Purchase Desk requests at the MCP boundary", async () => {
  const result = await httpClient.callTool({
    name: "evaluate_purchase_request",
    arguments: { input: { ...sampleInput, contract: "other/contract" } }
  });
  assert.equal(result.isError, true);
});

test("calculates kitchen demand directly from recipe, sales-plan and stock CSV text", async () => {
  const result = await httpClient.callTool({
    name: "calculate_kitchen_demand_from_csv",
    arguments: {
      input: {
        as_of: "2026-12-11",
        currency: "EUR",
        tax_basis: "ex_vat",
        request_id: "LOCAL-DEMAND-CSV-01",
        budget_minor: null,
        approval_threshold_minor: null,
        min_comparable_quotes: 2,
        max_delivery_days: null,
        allowed_suppliers: [],
        safety_buffer_pct: 5,
        recipes_csv: recipeText,
        sales_plan_csv: salesPlanText,
        stock_csv: stockText
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.contract, "legion-local-kitchen-demand-csv-result/1");
  assert.equal(result.structuredContent.normalized_input.recipes.length, 3);
  assert.equal(result.structuredContent.calculation.status, "REORDER_REQUIRED");
  assert.ok(result.structuredContent.calculation.purchase_request);
});

test("CSV kitchen demand keeps missing physical stock incomplete", async () => {
  const incompleteStockCsv = stockText
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("CHICKEN-01,"))
    .join("\n");
  const result = await httpClient.callTool({
    name: "calculate_kitchen_demand_from_csv",
    arguments: {
      input: {
        as_of: "2026-12-11",
        currency: "EUR",
        tax_basis: "ex_vat",
        request_id: "LOCAL-DEMAND-CSV-INCOMPLETE",
        budget_minor: null,
        approval_threshold_minor: null,
        min_comparable_quotes: 2,
        max_delivery_days: null,
        allowed_suppliers: [],
        safety_buffer_pct: 5,
        recipes_csv: recipeText,
        sales_plan_csv: salesPlanText,
        stock_csv: incompleteStockCsv
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.calculation.status, "INCOMPLETE_STOCK");
  assert.equal(result.structuredContent.calculation.purchase_request, null);
  assert.equal(result.structuredContent.calculation.missing_stock[0].reason, "STOCK_COUNT_REQUIRED");
});

test("evaluates Purchase Desk quotes directly from CSV and preserves unknown freight", async () => {
  const result = await httpClient.callTool({
    name: "evaluate_purchase_request_from_csv",
    arguments: {
      input: {
        as_of: sampleInput.as_of,
        request: sampleInput.request,
        items: sampleInput.items,
        quotes_csv: supplierQuotesCsv
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.contract, "legion-local-purchase-csv-result/1");
  const evaluation = result.structuredContent.evaluation;
  assert.equal(evaluation.contract, "legion-purchase-decision/1");
  const tomatoes = evaluation.lines.find((line) => line.item_id === "TOM-10");
  assert.equal(tomatoes.selected.quote_id, "TOM-B");
  assert.ok(tomatoes.excluded.some((quote) =>
    quote.quote_id === "TOM-C" && quote.reason === "UNKNOWN_SHIPPING_COST"
  ));
  const quickMart = result.structuredContent.normalized_input.quotes.find((quote) => quote.id === "TOM-C");
  assert.equal(quickMart.shipping_minor, null);
});

test("rejects CSV supplier quotes with an unknown item before calculation", async () => {
  const invalidCsv = supplierQuotesCsv.replaceAll(",TOM-10,", ",UNKNOWN-ITEM,");
  const result = await httpClient.callTool({
    name: "evaluate_purchase_request_from_csv",
    arguments: {
      input: {
        as_of: sampleInput.as_of,
        request: sampleInput.request,
        items: sampleInput.items,
        quotes_csv: invalidCsv
      }
    }
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /unknown item_id/i);
});

test("evaluates menu costing directly from recipe CSV and a verified source receipt", async () => {
  const receipt = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: {
      input: sampleInput,
      created_at: "2026-12-11T12:00:00.000Z"
    }
  });
  const result = await httpClient.callTool({
    name: "evaluate_kitchen_menu_from_csv",
    arguments: {
      purchase_receipt: receipt.structuredContent,
      input: {
        as_of: "2026-12-11",
        currency: "EUR",
        target_food_cost_pct: 30,
        price_rounding_minor: 5,
        recipes_csv: recipeText
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.contract, "legion-local-kitchen-menu-csv-result/1");
  assert.equal(result.structuredContent.evaluation.missing_cost_recipe_count, 1);
  const salad = result.structuredContent.evaluation.recipes.find((recipe) => recipe.recipe_id === "SALAD-01");
  const chicken = result.structuredContent.evaluation.recipes.find((recipe) => recipe.recipe_id === "CHICKEN-01");
  assert.equal(salad.cost_per_portion_minor, 151);
  assert.equal(chicken.status, "MISSING_COSTS");
  assert.equal(chicken.cost_per_portion_minor, null);
});

test("one-call CSV cycle completes demand, unapproved purchase receipt and source-linked menu margin", async () => {
  const result = await httpClient.callTool({
    name: "run_kitchen_procurement_cycle_from_csv",
    arguments: {
      input: {
        as_of: "2026-12-11",
        request_id: "KITCHEN-CYCLE-CSV-01",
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
        recipes_csv: recipeText,
        sales_plan_csv: salesPlanText,
        stock_csv: stockText,
        quotes_csv: kitchenCycleQuotesCsv
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  const cycle = result.structuredContent;
  assert.equal(cycle.contract, "legion-kitchen-procurement-cycle/1");
  assert.equal(cycle.status, "READY_FOR_HUMAN_REVIEW");
  assert.equal(cycle.demand.calculation.status, "REORDER_REQUIRED");
  assert.equal(cycle.demand.verification.valid, true);
  assert.equal(cycle.purchase.verification.valid, true);
  assert.equal(cycle.purchase.receipt.contract, "legion-purchase-decision/1");
  assert.equal(cycle.purchase.receipt.approval, null);
  assert.equal(cycle.menu.verification.valid, true);
  assert.equal(cycle.menu.verification.source_cost_snapshot_matches, true);
  assert.equal(cycle.menu.report.source_receipt_digest, cycle.purchase.receipt.digest);
  assert.equal(cycle.human_gate.approval, null);
  assert.equal(cycle.human_gate.purchase_order_created, false);
  assert.equal(cycle.human_gate.payment_executed, false);
  assert.ok(cycle.missing_cost_recipes.length > 0);
  assert.ok(cycle.warnings.includes("HUMAN_APPROVAL_REQUIRED"));
});

test("one-call CSV cycle stops before purchase when a physical stock row is missing", async () => {
  const incompleteStockCsv = stockText
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("CHICKEN-01,"))
    .join("\n");
  const result = await httpClient.callTool({
    name: "run_kitchen_procurement_cycle_from_csv",
    arguments: {
      input: {
        as_of: "2026-12-11",
        request_id: "KITCHEN-CYCLE-STOCK-BLOCK",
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
        recipes_csv: recipeText,
        sales_plan_csv: salesPlanText,
        stock_csv: incompleteStockCsv,
        quotes_csv: kitchenCycleQuotesCsv
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  const cycle = result.structuredContent;
  assert.equal(cycle.status, "BLOCKED_INCOMPLETE_STOCK");
  assert.equal(cycle.demand.calculation.status, "INCOMPLETE_STOCK");
  assert.equal(cycle.demand.verification.valid, true);
  assert.equal(cycle.purchase, null);
  assert.equal(cycle.menu, null);
  assert.equal(cycle.human_gate.approval, null);
  assert.equal(cycle.human_gate.purchase_order_created, false);
});

test("one-call CSV cycle returns purchase request when supplier quotes are not yet supplied", async () => {
  const result = await httpClient.callTool({
    name: "run_kitchen_procurement_cycle_from_csv",
    arguments: {
      input: {
        as_of: "2026-12-11",
        request_id: "KITCHEN-CYCLE-QUOTES-REQUIRED",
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
        recipes_csv: recipeText,
        sales_plan_csv: salesPlanText,
        stock_csv: stockText
      }
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.status, "QUOTES_REQUIRED");
  assert.ok(result.structuredContent.purchase_request);
  assert.equal(result.structuredContent.purchase, null);
  assert.equal(result.structuredContent.menu, null);
  assert.equal(result.structuredContent.human_gate.approval, null);
});

test("calculates ingredient demand and emits a valid Purchase Desk hand-off", async () => {
  const result = await httpClient.callTool({
    name: "calculate_kitchen_demand",
    arguments: { input: demandInput }
  });

  const report = result.structuredContent;
  assert.equal(report.status, "REORDER_REQUIRED");
  assert.equal(report.incomplete_stock_count, 0);
  assert.ok(report.purchase_request);
  assert.equal(report.purchase_request.contract, "legion-purchase-desk-input/1");
  assert.equal(report.purchase_request.items.length, 3);
});

test("missing kitchen stock blocks the whole demand-to-purchase hand-off", async () => {
  const incompleteInput = {
    ...demandInput,
    stock: demandInput.stock.filter((line) => line.ingredient_id !== "CHICKEN-01")
  };
  const result = await httpClient.callTool({
    name: "calculate_kitchen_demand",
    arguments: { input: incompleteInput }
  });

  assert.equal(result.structuredContent.status, "INCOMPLETE_STOCK");
  assert.equal(result.structuredContent.incomplete_stock_count, 1);
  assert.equal(result.structuredContent.purchase_request, null);
  assert.equal(result.structuredContent.missing_stock[0].reason, "STOCK_COUNT_REQUIRED");
});

test("creates and verifies a deterministic kitchen demand report", async () => {
  const createdAt = "2026-12-11T12:00:00.000Z";
  const report = await httpClient.callTool({
    name: "create_kitchen_demand_report",
    arguments: { input: demandInput, created_at: createdAt }
  });
  const verified = await httpClient.callTool({
    name: "verify_kitchen_demand_report",
    arguments: { report: report.structuredContent }
  });

  assert.equal(verified.structuredContent.valid, true);
  assert.equal(verified.structuredContent.integrity_valid, true);
  assert.equal(verified.structuredContent.recalculation_matches, true);

  const tampered = structuredClone(report.structuredContent);
  tampered.evaluation.reorder_line_count += 1;
  const rejected = await httpClient.callTool({
    name: "verify_kitchen_demand_report",
    arguments: { report: tampered }
  });
  assert.equal(rejected.structuredContent.valid, false);
});

test("evaluates kitchen margins from a verified purchase receipt and keeps missing costs explicit", async () => {
  const receipt = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: {
      input: sampleInput,
      created_at: "2026-12-11T12:00:00.000Z"
    }
  });

  const result = await httpClient.callTool({
    name: "evaluate_kitchen_menu",
    arguments: {
      purchase_receipt: receipt.structuredContent,
      input: menuInput
    }
  });

  assert.equal(result.isError, undefined, JSON.stringify(result));
  const evaluation = result.structuredContent.evaluation;
  assert.equal(evaluation.contract, "legion-kitchen-margin-report/1");
  assert.equal(evaluation.missing_cost_recipe_count, 1);
  const salad = evaluation.recipes.find((recipe) => recipe.recipe_id === "SALAD-01");
  const chicken = evaluation.recipes.find((recipe) => recipe.recipe_id === "CHICKEN-01");
  assert.equal(salad.cost_per_portion_minor, 151);
  assert.equal(chicken.status, "MISSING_COSTS");
  assert.equal(chicken.cost_per_portion_minor, null);
});

test("creates a kitchen margin report and verifies its embedded costs against the original purchase receipt", async () => {
  const receipt = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: {
      input: sampleInput,
      created_at: "2026-12-11T12:00:00.000Z"
    }
  });
  const report = await httpClient.callTool({
    name: "create_kitchen_margin_report",
    arguments: {
      purchase_receipt: receipt.structuredContent,
      input: menuInput,
      created_at: "2026-12-11T12:01:00.000Z"
    }
  });
  assert.equal(report.isError, undefined, JSON.stringify(report));
  const verified = await httpClient.callTool({
    name: "verify_kitchen_margin_report",
    arguments: {
      purchase_receipt: receipt.structuredContent,
      report: report.structuredContent
    }
  });

  assert.equal(verified.isError, undefined, JSON.stringify(verified));
  assert.equal(verified.structuredContent.valid, true);
  assert.equal(verified.structuredContent.source_receipt_valid, true);
  assert.equal(verified.structuredContent.source_snapshot_matches, true);

  const tampered = structuredClone(report.structuredContent);
  tampered.cost_snapshot.ingredients[0].unit_cost_minor += 1;
  const rejected = await httpClient.callTool({
    name: "verify_kitchen_margin_report",
    arguments: {
      purchase_receipt: receipt.structuredContent,
      report: tampered
    }
  });
  assert.equal(rejected.structuredContent.valid, false);
  assert.equal(rejected.structuredContent.source_snapshot_matches, false);
});

test("launches and answers over real stdio", async () => {
  stdioClient = new Client(
    { name: "legion-stdio-smoke-test", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } }
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(packageRoot, "server.mjs")],
    cwd: repoRoot
  });
  await stdioClient.connect(transport);

  const { tools } = await stdioClient.listTools();
  assert.ok(tools.some((tool) => tool.name === "calculate_kitchen_demand"));
  assert.ok(tools.some((tool) => tool.name === "calculate_kitchen_demand_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "evaluate_purchase_request_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "evaluate_kitchen_menu_from_csv"));
  assert.ok(tools.some((tool) => tool.name === "run_kitchen_procurement_cycle_from_csv"));

  const result = await stdioClient.callTool({
    name: "calculate_kitchen_demand",
    arguments: { input: demandInput }
  });
  assert.equal(result.structuredContent.status, "REORDER_REQUIRED");
});
