import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runKitchenScenario, verifyKitchenScenario } from "../apps/kitchen-operations/engine.mjs";
import { scenarioFromCsv } from "../apps/kitchen-operations/file-adapter.mjs";
import { exportRecipeCsv } from "../apps/kitchen-margin-watch/recipe-csv.mjs";
import { exportQuoteCsv } from "../apps/purchase-desk/csv.mjs";
import { sha256Hex } from "../apps/purchase-desk/engine.mjs";
import { createLocalizer, formatDate } from "../apps/shared/locale.mjs";
import { messages } from "../apps/kitchen-operations/messages.mjs";
import { messages as procurementMessages } from "../apps/procurement-intelligence/messages.mjs";

const sample = async (currency) => JSON.parse(await readFile(new URL(
  "../apps/kitchen-operations/demo-" + currency + ".json", import.meta.url
)));

test("portions flow through stock, supplier recommendation and exact recipe margin", async () => {
  const input = await sample("kwd");
  await assert.rejects(() => runKitchenScenario({...input, approval: {} }), /Unknown kitchen scenario field/);
  const high = await runKitchenScenario(input);
  assert.equal(high.purchase.evaluation.lines[0].selected.quote_id, "B");
  assert.equal(high.demand.evaluation.lines[0].reorder_quantity, 8);
  assert.equal(high.margin.evaluation.recipes[0].cost_per_portion_minor, 64);
  input.demand.sales_plan[0].portions = 20;
  const low = await runKitchenScenario(input);
  assert.equal(low.purchase.evaluation.lines[0].selected.quote_id, "A");
  assert.equal(low.demand.evaluation.lines[0].reorder_quantity, 2);
  assert.equal(low.margin.evaluation.recipes[0].cost_per_portion_minor, 130);
  assert.ok(await verifyKitchenScenario(high));
  assert.ok(await verifyKitchenScenario(low));
  low.margin.evaluation.recipes[0].cost_per_portion_minor = 1;
  const {digest, ...payload} = low;
  low.digest = await sha256Hex(payload);
  assert.equal(await verifyKitchenScenario(low), false);
});

test("zero-decimal scenario preserves separate review and fails closed on unknown freight or stock", async () => {
  const input = await sample("jpy");
  const result = await runKitchenScenario(input);
  assert.equal(result.purchase.evaluation.policy_status, "APPROVAL_REQUIRED");
  assert.equal(result.purchase.approval, null);
  const approval = {approved_by:"Reviewer", approved_at:"2026-12-11T00:00:00Z"};
  const reviewed = await runKitchenScenario(input, {approval});
  assert.deepEqual(reviewed.purchase.approval, approval);
  assert.ok(await verifyKitchenScenario(reviewed));
  for (const quote of input.quotes) quote.shipping_minor = null;
  const blocked = await runKitchenScenario(input);
  assert.equal(blocked.purchase.evaluation.policy_status, "BLOCKED");
  assert.equal(blocked.margin, null);
  await assert.rejects(() => runKitchenScenario(input, {approval}), /Blocked/);
  input.demand.stock = [];
  const missing = await runKitchenScenario(input);
  assert.equal(missing.demand.evaluation.status, "INCOMPLETE_STOCK");
  assert.equal(missing.purchase, null);
});

test("CSV adapter runs the same pipeline as JSON and rejects a conflicting unit", async () => {
  const input = await sample("kwd");
  const { recipes, sales_plan, stock, ...parameters } = input.demand;
  const files = {
    settings:{...parameters, target_food_cost_pct:30, price_rounding_minor:5},
    recipeCsv:exportRecipeCsv(recipes, "KWD"),
    portionsCsv:"recipe_id,portions\nSOUP,80\n",
    stockCsv:"ingredient_id,ingredient_name,on_hand,safety_stock,unit\nLENTILS,Lentils,1,1,kg\n",
    quoteCsv:exportQuoteCsv(input.quotes)
  };
  const adapted = await runKitchenScenario(scenarioFromCsv(files));
  assert.equal(adapted.purchase.evaluation.grand_total_minor, 6400);
  assert.equal(adapted.margin.evaluation.recipes[0].cost_per_portion_minor, 64);
  assert.throws(() => scenarioFromCsv({...files,stockCsv:files.stockCsv.replace(",kg",",L")}), /unit/i);
});

test("French and Spanish translations cover all keys and dates keep the source day", () => {
  for (const catalog of [messages, procurementMessages]) {
    for (const code of ["fr", "es"]) assert.deepEqual(Object.keys(catalog[code]).sort(), Object.keys(catalog.en).sort());
  }
  assert.equal(createLocalizer(messages, ["ar", "es-MX"]).locale, "es-MX");
  assert.equal(createLocalizer({...messages, ar:{}}, ["ar-KW"]).direction, "rtl");
  assert.equal(formatDate("2026-12-11", "fr-FR"), "11 décembre 2026");
  assert.match(formatDate("2026-12-11", "es-MX"), /11 de diciembre de 2026/);
});
