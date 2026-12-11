import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createReceipt } from "../apps/purchase-desk/engine.mjs";
import {
  deriveIngredientCosts, evaluateMenu, createMarginReport, verifyMarginReport,
  compareCostSnapshots, unitInfo
} from "../apps/kitchen-margin-watch/engine.mjs";
import { parseRecipeCsv, exportRecipeCsv } from "../apps/kitchen-margin-watch/recipe-csv.mjs";

const purchaseInput = JSON.parse(await readFile(new URL("../apps/purchase-desk/sample-input.json", import.meta.url), "utf8"));
const recipeCsv = await readFile(new URL("../apps/kitchen-margin-watch/sample-recipes.csv", import.meta.url), "utf8");

async function getSnapshot() {
  const receipt = await createReceipt(purchaseInput, {created_at:"2026-12-11T00:00:00.000Z"});
  return {receipt, snapshot:await deriveIngredientCosts(receipt)};
}

test("unit conversion supports mass, volume and count but rejects unknown dimensions", () => {
  assert.deepEqual(unitInfo("kg"), {dimension:"mass",factor:1000,base_unit:"g"});
  assert.equal(unitInfo("ml").dimension, "volume");
  assert.equal(unitInfo("each").dimension, "count");
  assert.equal(unitInfo("box"), null);
});

test("derives per-unit ingredient costs only from a valid recalculable Purchase Desk receipt", async () => {
  const {receipt,snapshot} = await getSnapshot();
  assert.equal(snapshot.contract, "legion-ingredient-cost-snapshot/1");
  assert.equal(snapshot.source_receipt_digest, receipt.digest);
  assert.equal(snapshot.ingredients.length, 3);
  assert.equal(snapshot.ingredients.find((item)=>item.ingredient_id==="TOM-10").unit_cost_minor, 720);
  assert.equal(snapshot.ingredients.find((item)=>item.ingredient_id==="RICE-20").unit_cost_minor, 210);
  assert.equal(snapshot.ingredients.find((item)=>item.ingredient_id==="OIL-5").unit_cost_minor, 810);
});

test("rejects a tampered source purchase receipt", async () => {
  const {receipt} = await getSnapshot();
  const tampered = structuredClone(receipt);
  tampered.evaluation.lines[0].selected.landed_total_minor += 1;
  await assert.rejects(() => deriveIngredientCosts(tampered), /Purchase Desk receipt rejected/);
});

test("recipe CSV groups menu items and preserves decimals, quoted commas and yield", () => {
  const recipes = parseRecipeCsv(recipeCsv);
  assert.equal(recipes.length, 3);
  assert.equal(recipes[0].recipe_id, "SALAD-01");
  assert.equal(recipes[0].menu_price_minor, 750);
  assert.equal(recipes[0].ingredients[0].quantity_per_portion, 180);
  assert.equal(recipes[0].ingredients[0].edible_yield_pct, 92);
  const csv = exportRecipeCsv(recipes);
  assert.deepEqual(parseRecipeCsv(csv), recipes);
});

test("rejects recipe rows with inconsistent menu prices, duplicate components and unsupported units", () => {
  const header = "recipe_id,recipe_name,menu_price,ingredient_id,ingredient_name,ingredient_unit,quantity_per_portion,edible_yield_pct";
  assert.throws(() => parseRecipeCsv(header + "\nR1,Salad,7.50,T1,Tomato,g,100,90\nR1,Salad,8.00,O1,Oil,ml,10,100\n"), /menu_price must remain identical/);
  assert.throws(() => parseRecipeCsv(header + "\nR1,Salad,7.50,T1,Tomato,box,1,100\n"), /unsupported ingredient unit/);
  assert.throws(() => parseRecipeCsv(header + "\nR1,Salad,7.50,T1,Tomato,g,100,0\n"), /edible_yield_pct/);
});

test("converts kg purchase costs to gram recipe costs and applies edible yield", async () => {
  const {snapshot} = await getSnapshot();
  const recipes = parseRecipeCsv(recipeCsv);
  const input = {
    contract:"legion-kitchen-margin/1",
    as_of:"2026-12-11",
    currency:"EUR",
    target_food_cost_pct:30,
    price_rounding_minor:5,
    recipes:[recipes[0]]
  };
  const result = evaluateMenu(input,snapshot);
  const salad = result.recipes[0];
  assert.equal(salad.status,"ON_TARGET");
  assert.equal(salad.cost_per_portion_minor,151);
  assert.equal(salad.food_cost_pct,20.13);
  assert.equal(salad.target_menu_price_minor,505);
  assert.equal(salad.ingredients[0].purchase_quote_id,"TOM-B");
});

test("missing supplier cost blocks a dish calculation instead of assuming zero", async () => {
  const {snapshot} = await getSnapshot();
  const recipes = parseRecipeCsv(recipeCsv);
  const input = {
    contract:"legion-kitchen-margin/1",
    as_of:"2026-12-11",
    currency:"EUR",
    target_food_cost_pct:30,
    price_rounding_minor:5,
    recipes:[recipes.find((recipe)=>recipe.recipe_id==="CHICKEN-01")]
  };
  const result = evaluateMenu(input,snapshot);
  assert.equal(result.recipes[0].status,"MISSING_COSTS");
  assert.equal(result.recipes[0].cost_per_portion_minor,null);
  assert.equal(result.recipes[0].target_menu_price_minor,null);
  assert.equal(result.recipes[0].missing[0].ingredient_id,"CHICKEN-01");
});

test("flags a menu item above the target food-cost percentage", async () => {
  const {snapshot} = await getSnapshot();
  const input = {
    contract:"legion-kitchen-margin/1",
    as_of:"2026-12-11",
    currency:"EUR",
    target_food_cost_pct:15,
    price_rounding_minor:5,
    recipes:[{
      recipe_id:"SALAD",recipe_name:"Tomato salad",menu_price_minor:750,
      ingredients:[
        {ingredient_id:"TOM-10",ingredient_name:"Tomatoes",unit:"g",quantity_per_portion:180,edible_yield_pct:92},
        {ingredient_id:"OIL-5",ingredient_name:"Olive oil",unit:"ml",quantity_per_portion:12,edible_yield_pct:100}
      ]
    }]
  };
  const result=evaluateMenu(input,snapshot);
  assert.equal(result.recipes[0].status,"PRICE_REVIEW");
  assert.ok(result.recipes[0].target_menu_price_minor > result.recipes[0].menu_price_minor);
});

test("cost movement compares normalized unit prices when purchase units change", () => {
  const previous = {ingredients:[{ingredient_id:"TOM-10",name:"Tomatoes",unit:"kg",unit_cost_minor:720,supplier:"A"}]};
  const current = {ingredients:[{ingredient_id:"TOM-10",name:"Tomatoes",unit:"g",unit_cost_minor:0.8,supplier:"B"}]};
  const changes = compareCostSnapshots(previous,current);
  assert.equal(changes.length,1);
  assert.equal(changes[0].change_pct,11.11);
  assert.equal(changes[0].previous_cost_minor_per_base_unit,0.72);
});

test("menu evidence report verifies digest and deterministic recalculation, detects tampering", async () => {
  const {snapshot} = await getSnapshot();
  const recipes = parseRecipeCsv(recipeCsv);
  const input = {
    contract:"legion-kitchen-margin/1",
    as_of:"2026-12-11",
    currency:"EUR",
    target_food_cost_pct:30,
    price_rounding_minor:5,
    recipes:[recipes[0]]
  };
  const report = await createMarginReport(input,snapshot,{created_at:"2026-12-11T00:00:00.000Z"});
  const verified = await verifyMarginReport(report);
  assert.equal(verified.valid,true);
  const tampered = structuredClone(report);
  tampered.evaluation.recipes[0].cost_per_portion_minor += 1;
  const rejected = await verifyMarginReport(tampered);
  assert.equal(rejected.valid,false);
  assert.equal(rejected.integrity_valid,false);
  assert.equal(rejected.recalculation_matches,false);
});
