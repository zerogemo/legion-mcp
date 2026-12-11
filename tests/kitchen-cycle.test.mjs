import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

import { runKitchenProcurementCycleFromCsv } from "../apps/kitchen-cycle/engine.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const read = (path) => readFile(join(root, path), "utf8");

const recipesCsv = await read("apps/kitchen-margin-watch/sample-recipes.csv");
const salesPlanCsv = await read("apps/kitchen-demand-planner/sample-sales-plan.csv");
const stockCsv = await read("apps/kitchen-demand-planner/sample-stock.csv");
const quotesCsv = await read("integrations/local-purchase-desk-mcp/examples/kitchen-cycle-supplier-quotes.example.csv");

function input(overrides = {}) {
  return {
    as_of: "2026-12-11",
    request_id: "KITCHEN-CYCLE-UI-TEST",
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
    quotes_csv: quotesCsv,
    ...overrides
  };
}

test("shared browser/MCP engine produces a verified end-to-end kitchen cycle", async () => {
  const result = await runKitchenProcurementCycleFromCsv(input());

  assert.equal(result.contract, "legion-kitchen-procurement-cycle/1");
  assert.equal(result.status, "READY_FOR_HUMAN_REVIEW");
  assert.equal(result.demand.calculation.status, "REORDER_REQUIRED");
  assert.equal(result.demand.verification.valid, true);
  assert.equal(result.purchase.verification.valid, true);
  assert.equal(result.purchase.receipt.approval, null);
  assert.equal(result.menu.verification.valid, true);
  assert.equal(result.menu.report.source_receipt_digest, result.purchase.receipt.digest);
  assert.equal(result.human_gate.approval, null);
  assert.equal(result.human_gate.purchase_order_created, false);
  assert.equal(result.human_gate.payment_executed, false);
  assert.ok(result.missing_cost_recipes.length > 0);
});

test("shared engine stops before quotes, receipts and margin when physical stock is incomplete", async () => {
  const incompleteStock = stockCsv
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("CHICKEN-01,"))
    .join("\n");

  const result = await runKitchenProcurementCycleFromCsv(input({
    stock_csv: incompleteStock
  }));

  assert.equal(result.status, "BLOCKED_INCOMPLETE_STOCK");
  assert.equal(result.demand.verification.valid, true);
  assert.equal(result.purchase, null);
  assert.equal(result.menu, null);
  assert.equal(result.human_gate.purchase_order_created, false);
});

test("shared engine returns a demand-generated Purchase Desk request when supplier quotes are missing", async () => {
  const result = await runKitchenProcurementCycleFromCsv(input({
    quotes_csv: ""
  }));

  assert.equal(result.status, "QUOTES_REQUIRED");
  assert.ok(result.purchase_request);
  assert.equal(result.purchase, null);
  assert.equal(result.menu, null);
});

test("shared engine rejects oversized CSV and invalid timestamps before calculation", async () => {
  await assert.rejects(
    runKitchenProcurementCycleFromCsv(input({ recipes_csv: "x".repeat(2_000_001) })),
    /2 MB/
  );
  await assert.rejects(
    runKitchenProcurementCycleFromCsv(input({ created_at: "2026-12-11T12:00:00" })),
    /ISO 8601 timestamp/
  );
});
