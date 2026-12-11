import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  calculateDemand, createDemandReport, verifyDemandReport
} from "../apps/kitchen-demand-planner/engine.mjs";
import {
  parseSalesPlanCsv, parseStockCsv
} from "../apps/kitchen-demand-planner/csv.mjs";
import { parseRecipeCsv } from "../apps/kitchen-margin-watch/recipe-csv.mjs";
import { validateInput as validatePurchaseInput } from "../apps/purchase-desk/engine.mjs";

const recipes = parseRecipeCsv(await readFile(new URL("../apps/kitchen-margin-watch/sample-recipes.csv", import.meta.url), "utf8"));
const sales = parseSalesPlanCsv(await readFile(new URL("../apps/kitchen-demand-planner/sample-sales-plan.csv", import.meta.url), "utf8"), recipes);
const stock = parseStockCsv(await readFile(new URL("../apps/kitchen-demand-planner/sample-stock.csv", import.meta.url), "utf8"), recipes);

function input(overrides = {}) {
  return {
    contract:"legion-kitchen-demand/1",
    as_of:"2026-12-11",
    currency:"EUR",
    tax_basis:"ex_vat",
    request_id:"DEMAND-TEST-01",
    budget_minor:20000,
    approval_threshold_minor:10000,
    min_comparable_quotes:2,
    max_delivery_days:7,
    allowed_suppliers:["FreshFoods","KitchenSupply"],
    safety_buffer_pct:5,
    recipes,
    sales_plan:sales,
    stock,
    ...overrides
  };
}

test("sample forecast converts recipe units, edible yield and stock into a Purchase Desk request", () => {
  const result = calculateDemand(input());
  assert.equal(result.contract,"legion-kitchen-demand-report/1");
  assert.equal(result.status,"REORDER_REQUIRED");
  assert.equal(result.ingredient_count,4);
  assert.equal(result.reorder_line_count,3);
  assert.equal(result.incomplete_stock_count,0);
  const tomato = result.lines.find((line)=>line.ingredient_id==="TOM-10");
  assert.equal(tomato.purchase_unit,"kg");
  assert.equal(tomato.forecast_quantity,8.347826);
  assert.equal(tomato.reorder_quantity,6.765217);
  const oil = result.lines.find((line)=>line.ingredient_id==="OIL-5");
  assert.equal(oil.status,"STOCK_SUFFICIENT");
  assert.equal(oil.reorder_quantity,0);
  assert.ok(result.purchase_request);
  validatePurchaseInput(result.purchase_request);
  assert.equal(result.purchase_request.items.length,3);
  assert.equal(result.purchase_request.request.id,"DEMAND-TEST-01");
});

test("incomplete stock blocks the whole Purchase Desk request instead of assuming zero", () => {
  const incomplete = stock.filter((line)=>line.ingredient_id!=="CHICKEN-01");
  const result=calculateDemand(input({stock:incomplete}));
  assert.equal(result.status,"INCOMPLETE_STOCK");
  assert.equal(result.incomplete_stock_count,1);
  assert.equal(result.purchase_request,null);
  assert.equal(result.missing_stock[0].reason,"STOCK_COUNT_REQUIRED");
  assert.equal(result.lines.find((line)=>line.ingredient_id==="CHICKEN-01").reorder_quantity,null);
});

test("stock dimension mismatches block request generation", () => {
  const invalid=stock.map((line)=>line.ingredient_id==="TOM-10"?{...line,unit:"L"}:line);
  const result=calculateDemand(input({stock:invalid}));
  assert.equal(result.status,"INCOMPLETE_STOCK");
  assert.equal(result.purchase_request,null);
  assert.ok(result.missing_stock.some((line)=>line.ingredient_id==="TOM-10"&&line.reason==="STOCK_UNIT_DIMENSION_MISMATCH"));
});

test("zero planned portions produce zero demand and do not recommend replenishment", () => {
  const zero=sales.map((line)=>({...line,portions:0}));
  const result=calculateDemand(input({sales_plan:zero,stock:stock.map((line)=>({...line,on_hand:0,safety_stock:0}))}));
  assert.equal(result.status,"STOCK_SUFFICIENT");
  assert.equal(result.reorder_line_count,0);
  assert.equal(result.purchase_request,null);
  assert.ok(result.lines.every((line)=>line.forecast_quantity===0 && line.reorder_quantity===0));
});

test("safety buffer and safety stock are separate and cumulative", () => {
  const narrowRecipes=[recipes[0]];
  const narrowSales=[sales[0]];
  const tomatoStock=[stock.find((line)=>line.ingredient_id==="TOM-10")];
  const result=calculateDemand(input({
    recipes:narrowRecipes,
    sales_plan:narrowSales,
    stock:tomatoStock,
    safety_buffer_pct:10
  }));
  const tomato=result.lines[0];
  assert.equal(tomato.forecast_quantity,7.826087);
  assert.equal(tomato.safety_buffer_quantity,0.782609);
  assert.equal(tomato.reorder_quantity,6.608696);
});

test("sales CSV requires exactly one non-negative whole-number portion row per recipe", () => {
  assert.throws(()=>parseSalesPlanCsv("recipe_id,portions\nSALAD-01,10\n",recipes),/missing forecast rows/i);
  assert.throws(()=>parseSalesPlanCsv("recipe_id,portions\nSALAD-01,-1\nRICE-01,2\nCHICKEN-01,3\n",recipes),/non-negative whole number/i);
  assert.throws(()=>parseSalesPlanCsv("recipe_id,portions\nSALAD-01,1\nSALAD-01,2\nRICE-01,3\nCHICKEN-01,4\n",recipes),/duplicate recipe_id/i);
});

test("engine rejects duplicate stock IDs and stock entries unrelated to the menu", () => {
  const duplicate=[...stock,{...stock[0]}];
  assert.throws(()=>calculateDemand(input({stock:duplicate})),/duplicate stock row/i);
  assert.throws(()=>calculateDemand(input({stock:[...stock,{ingredient_id:"UNKNOWN",ingredient_name:"Unknown",on_hand:1,safety_stock:0,unit:"kg"}]})),/not used in recipes/i);
});

test("stock CSV rejects duplicate IDs and dimension mismatches", () => {
  const header="ingredient_id,ingredient_name,on_hand,safety_stock,unit\n";
  assert.throws(()=>parseStockCsv(header+"TOM-10,Tomatoes,1,1,kg\nTOM-10,Tomatoes,2,1,kg\n",recipes),/duplicate ingredient_id/i);
  assert.throws(()=>parseStockCsv(header+"TOM-10,Tomatoes,1,1,L\n",recipes),/incompatible with recipe unit/i);
});

test("demand report digest verifies and detects result tampering", async () => {
  const report=await createDemandReport(input(),{created_at:"2026-12-11T00:00:00.000Z"});
  assert.equal((await verifyDemandReport(report)).valid,true);
  const tampered=structuredClone(report);
  tampered.evaluation.lines[0].reorder_quantity+=1;
  const rejected=await verifyDemandReport(tampered);
  assert.equal(rejected.valid,false);
  assert.equal(rejected.integrity_valid,false);
  assert.equal(rejected.recalculation_matches,false);
});

test("zero planned portions still require a stock record for each known ingredient", () => {
  const zero=sales.map((line)=>({...line,portions:0}));
  const missing=stock.filter((line)=>line.ingredient_id!=="OIL-5");
  const result=calculateDemand(input({sales_plan:zero,stock:missing}));
  assert.equal(result.status,"INCOMPLETE_STOCK");
  assert.equal(result.purchase_request,null);
});
