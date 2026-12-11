import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { currencies, formatMoney, minorDecimal, parseMinor, minorDigits } from "../apps/shared/money.mjs";
import { parseRows } from "../apps/shared/csv.mjs";
import { parseQuoteCsv, exportQuoteCsv } from "../apps/purchase-desk/csv.mjs";
import { evaluateDecision, createReceipt, verifyReceipt } from "../apps/purchase-desk/engine.mjs";
import { parseRecipeCsv, exportRecipeCsv } from "../apps/kitchen-margin-watch/recipe-csv.mjs";
import { EXACT_MARGIN_CONTRACT, deriveIngredientCosts, compareCostSnapshots, createMarginReport, verifyMarginReport } from "../apps/kitchen-margin-watch/engine.mjs";

const sample = JSON.parse(await readFile(new URL("../apps/purchase-desk/sample-input.json", import.meta.url)));
const schema = JSON.parse(await readFile(new URL("../apps/purchase-desk/input.schema.json", import.meta.url)));

test("offline ISO codes and schema agree, including zero, two, three and four digits", () => {
  assert.deepEqual(schema.$defs.currency.enum, currencies);
  assert.deepEqual(["JPY", "KRW", "USD", "GBP", "EUR", "KWD", "BHD", "OMR", "CLF"].map(minorDigits), [0,0,2,2,2,3,3,3,4]);
  for (const code of ["XXX", "XAU", "usd", "constructor", "ZZZ"]) assert.throws(() => minorDigits(code));
});

test("minor units survive the full safe range and formatting preserves fractions", () => {
  for (const code of ["JPY", "EUR", "KWD", "CLF"]) {
    assert.equal(parseMinor(minorDecimal(Number.MAX_SAFE_INTEGER, code), code), Number.MAX_SAFE_INTEGER);
  }
  assert.equal(formatMoney(Number.MAX_SAFE_INTEGER, "USD", "en-US"), "$90,071,992,547,409.91");
  assert.equal(formatMoney(-1, "USD", "en-US"), "-$0.01");
  assert.match(formatMoney(12345, "KWD", "fr-FR"), /12,345/);
  assert.match(formatMoney(12345, "JPY", "ja-JP"), /12,345/);
  for (const invalid of ["1,25", "1e2", "1.001", "-1", "NaN", "01", "90071992547409.92"]) assert.throws(() => parseMinor(invalid, "EUR"));
  assert.throws(() => parseMinor("1.0", "JPY"));
  assert.equal(parseMinor("", "EUR", "Shipping", { nullable: true }), null);
  assert.equal(parseMinor("0", "EUR"), 0);
});

test("strict CSV quoting rejects trailing data while retaining escaped quotes and newlines", () => {
  assert.throws(() => parseRows('"a"x,b'));
  assert.throws(() => parseRows('"",""x'));
  assert.deepEqual(parseRows('\uFEFF"field","line\r\nwith ""quotes"""\r\n'), [["field", 'line\r\nwith "quotes"']]);
});

test("CSV amounts round-trip by currency and explicit recipe currency prevents reinterpretation", () => {
  for (const currency of ["JPY", "EUR", "KWD"]) {
    const quote = { ...sample.quotes[0], source_reference: "", currency, price_per_pack_minor: Number.MAX_SAFE_INTEGER, shipping_minor: null, fees_minor: 0 };
    assert.deepEqual(parseQuoteCsv(exportQuoteCsv([quote]), sample.items)[0], quote);
    const recipes = [{recipe_id:"meal",recipe_name:"Meal",menu_price_minor:Number.MAX_SAFE_INTEGER,ingredients:[{ingredient_id:"test",ingredient_name:"Test",unit:"kg",quantity_per_portion:1,edible_yield_pct:100}]}];
    const csv = exportRecipeCsv(recipes, currency);
    assert.deepEqual(parseRecipeCsv(csv, currency), recipes);
    assert.throws(() => parseRecipeCsv(csv, "USD"), /currency must match/);
  }
});

test("JPY and KWD receipts verify; mixed quotes, overflow and cross-currency history are blocked", async () => {
  for (const currency of ["EUR", "GBP", "USD", "JPY", "KWD"]) {
    const input = structuredClone(sample);
    input.request.currency = currency;
    for (const quote of input.quotes) quote.currency = currency;
    const receipt = await createReceipt(input);
    assert.equal((await verifyReceipt(receipt)).valid, true);
    input.quotes[0].currency = currency === "JPY" ? "KWD" : "JPY";
    assert.ok(evaluateDecision(input).lines.some((line) => line.excluded.some((row) => row.reason === "CURRENCY_MISMATCH")));
    input.quotes[0].currency = currency;
    input.quotes[0].price_per_pack_minor = Number.MAX_SAFE_INTEGER;
    input.quotes[0].fees_minor = 1;
    assert.ok(evaluateDecision(input).lines.some((line) => line.excluded.some((row) => row.reason === "TOTAL_OUT_OF_RANGE")));
    const snapshot = await deriveIngredientCosts(receipt);
    assert.deepEqual(compareCostSnapshots({...snapshot,currency:currency === "JPY" ? "KWD" : "JPY"}, snapshot), []);
  }
});

test("v2 costing rounds exact ratios, verifies evidence and rejects unsafe target prices", async () => {
  const ingredient = {ingredient_id:"lime",ingredient_name:"Lime",unit:"each",quantity_per_portion:0.29,edible_yield_pct:100};
  const snapshot = {source_receipt_digest:"digest",source_receipt_policy_status:"PASS",as_of:"2026-12-11",currency:"KWD",
    ingredients:[{ingredient_id:"lime",unit:"each",unit_cost_minor:50,landed_total_minor:100,units_delivered:2,packs_ordered:2,pack_units:1,supplier:"Demo",quote_id:"1"}]};
  const input = {contract:EXACT_MARGIN_CONTRACT,as_of:snapshot.as_of,currency:"KWD",price_rounding_minor:1,target_food_cost_pct:30,
    recipes:[{recipe_id:"demo",recipe_name:"Demo",menu_price_minor:50,ingredients:[ingredient]}]};
  const report = await createMarginReport(input, snapshot);
  assert.equal(report.evaluation.recipes[0].cost_per_portion_minor, 15);
  assert.equal(report.evaluation.recipes[0].target_menu_price_minor, 50);
  assert.equal(report.evaluation.recipes[0].status, "ON_TARGET");
  assert.equal((await verifyMarginReport(report)).valid, true);
  await assert.rejects(() => createMarginReport({...input,target_food_cost_pct:1e-20}, snapshot), /safe integer range/);
});

test("exact recipe costing preserves a half-minor-unit tie with fractional packs", async () => {
  const purchase = structuredClone(sample);
  purchase.items = [{id:"LIME",description:"Limes",unit:"kg",quantity:0.29}];
  purchase.quotes = [{...purchase.quotes[0],item_id:"LIME",pack_units:0.1,price_per_pack_minor:5,shipping_minor:0,fees_minor:0}];
  const snapshot = await deriveIngredientCosts(await createReceipt(purchase));
  assert.equal(snapshot.ingredients[0].units_delivered, 0.30000000000000004);
  const input = {
    contract:EXACT_MARGIN_CONTRACT, as_of:purchase.as_of, currency:"EUR", price_rounding_minor:1, target_food_cost_pct:30,
    recipes:[{recipe_id:"meal",recipe_name:"Meal",menu_price_minor:10,
      ingredients:[{ingredient_id:"LIME",ingredient_name:"Limes",unit:"kg",quantity_per_portion:0.01,edible_yield_pct:100}]}]
  };
  const report = await createMarginReport(input, snapshot);
  assert.equal(report.evaluation.recipes[0].cost_per_portion_minor, 1);
  assert.equal((await verifyMarginReport(report)).valid, true);
});
