import { checkedInteger, decimalRatio } from "../shared/decimal.mjs";
import { isCurrency } from "../shared/money.mjs";
import { verifyReceipt, canonicalJson, sha256Hex } from "../purchase-desk/engine.mjs";

const CONTRACT = "legion-kitchen-margin/1";
const REPORT_CONTRACT = "legion-kitchen-margin-report/1";
export const EXACT_MARGIN_CONTRACT = "legion-kitchen-margin/2";
const EXACT_REPORT_CONTRACT = "legion-kitchen-margin-report/2";

function reportContract(input) {
  return input.contract === EXACT_MARGIN_CONTRACT ? EXACT_REPORT_CONTRACT : REPORT_CONTRACT;
}

function exactLineCost(cost, item, purchaseUnit, recipeUnit) {
  const [quantity, quantityScale] = decimalRatio(item.quantity_per_portion);
  const [yieldPercent, yieldScale] = decimalRatio(item.edible_yield_pct);
  const [packQuantity, packScale] = decimalRatio(cost.pack_units);
  const numerator = BigInt(cost.landed_total_minor) * packScale * quantity * BigInt(recipeUnit.factor) * 100n * yieldScale;
  const denominator = BigInt(cost.packs_ordered) * packQuantity * quantityScale * BigInt(purchaseUnit.factor) * yieldPercent;
  return checkedInteger((2n * numerator + denominator) / (2n * denominator), "Ingredient " + item.ingredient_id + " cost");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isPositiveNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
function isSafeInt(value, min = 0) {
  return Number.isSafeInteger(value) && value >= min;
}
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function unitInfo(value) {
  const unit = String(value ?? "").trim().toLocaleLowerCase("en").replace(/\s+/g, "");
  const units = {
    g: {dimension:"mass", factor:1, base_unit:"g"},
    gram: {dimension:"mass", factor:1, base_unit:"g"},
    grams: {dimension:"mass", factor:1, base_unit:"g"},
    kg: {dimension:"mass", factor:1000, base_unit:"g"},
    kilogram: {dimension:"mass", factor:1000, base_unit:"g"},
    kilograms: {dimension:"mass", factor:1000, base_unit:"g"},
    ml: {dimension:"volume", factor:1, base_unit:"ml"},
    milliliter: {dimension:"volume", factor:1, base_unit:"ml"},
    milliliters: {dimension:"volume", factor:1, base_unit:"ml"},
    millilitre: {dimension:"volume", factor:1, base_unit:"ml"},
    millilitres: {dimension:"volume", factor:1, base_unit:"ml"},
    l: {dimension:"volume", factor:1000, base_unit:"ml"},
    liter: {dimension:"volume", factor:1000, base_unit:"ml"},
    liters: {dimension:"volume", factor:1000, base_unit:"ml"},
    litre: {dimension:"volume", factor:1000, base_unit:"ml"},
    litres: {dimension:"volume", factor:1000, base_unit:"ml"},
    each: {dimension:"count", factor:1, base_unit:"each"},
    ea: {dimension:"count", factor:1, base_unit:"each"},
    unit: {dimension:"count", factor:1, base_unit:"each"},
    units: {dimension:"count", factor:1, base_unit:"each"},
    pc: {dimension:"count", factor:1, base_unit:"each"},
    pcs: {dimension:"count", factor:1, base_unit:"each"},
    piece: {dimension:"count", factor:1, base_unit:"each"},
    pieces: {dimension:"count", factor:1, base_unit:"each"}
  };
  return units[unit] || null;
}

export async function deriveIngredientCosts(receipt) {
  const verification = await verifyReceipt(receipt);
  assert(verification.valid, "Purchase Desk receipt rejected: " + verification.errors.join(", "));
  const evaluation = receipt.evaluation;
  assert(isObject(evaluation) && Array.isArray(evaluation.lines), "Purchase Desk receipt has no line evaluation");
  const ingredients = [];
  const missing = [];

  for (const line of evaluation.lines) {
    if (!line.selected) {
      missing.push({ingredient_id:line.item_id, name:line.description, reason:"NO_SELECTED_PURCHASE_QUOTE"});
      continue;
    }
    const selected = line.selected;
    const unit = selected.pack_unit || line.unit;
    const info = unitInfo(unit);
    if (!info) {
      missing.push({ingredient_id:line.item_id, name:line.description, reason:"UNSUPPORTED_PURCHASE_UNIT", unit});
      continue;
    }
    if (!isPositiveNumber(selected.units_delivered) || !isSafeInt(selected.landed_total_minor)) {
      missing.push({ingredient_id:line.item_id, name:line.description, reason:"INVALID_SELECTED_QUOTE_TOTAL"});
      continue;
    }
    ingredients.push({
      ingredient_id:line.item_id,
      name:line.description,
      unit,
      dimension:info.dimension,
      unit_factor:info.factor,
      unit_cost_minor:selected.landed_total_minor / selected.units_delivered,
      landed_total_minor:selected.landed_total_minor,
      units_delivered:selected.units_delivered,
      packs_ordered:selected.packs_ordered,
      pack_units:selected.pack_units,
      currency:evaluation.currency,
      tax_basis:evaluation.tax_basis,
      supplier:selected.supplier,
      quote_id:selected.quote_id,
      source_reference:selected.source_reference || null,
      purchase_receipt_digest:receipt.digest,
      purchase_receipt_as_of:evaluation.as_of
    });
  }

  assert(ingredients.length > 0, "Purchase Desk receipt has no usable selected quote costs");
  return {
    contract:"legion-ingredient-cost-snapshot/1",
    source_receipt_digest:receipt.digest,
    source_receipt_policy_status:evaluation.policy_status,
    source_receipt_created_at:receipt.created_at || null,
    as_of:evaluation.as_of,
    currency:evaluation.currency,
    tax_basis:evaluation.tax_basis,
    ingredients,
    missing
  };
}

export function validateMenuInput(input) {
  assert(isObject(input), "Menu input must be an object");
  assert([CONTRACT, EXACT_MARGIN_CONTRACT].includes(input.contract), "Unsupported kitchen margin input contract");
  assert(validDate(input.as_of), "as_of must be a real YYYY-MM-DD date");
  assert(isCurrency(input.currency), "currency must be a supported ISO 4217 code");
  assert(isPositiveNumber(input.target_food_cost_pct) && input.target_food_cost_pct < 100, "target_food_cost_pct must be greater than zero and below 100");
  assert(isSafeInt(input.price_rounding_minor, 1) && input.price_rounding_minor <= 10000, "price_rounding_minor must be between 1 and 10000 minor units");
  assert(Array.isArray(input.recipes) && input.recipes.length > 0 && input.recipes.length <= 500, "recipes must contain 1 to 500 menu items");
  const recipeIds = new Set();

  for (const [recipeIndex, recipe] of input.recipes.entries()) {
    assert(isObject(recipe), "recipe " + recipeIndex + " must be an object");
    assert(typeof recipe.recipe_id === "string" && recipe.recipe_id.trim(), "recipe " + recipeIndex + " needs a recipe_id");
    assert(!recipeIds.has(recipe.recipe_id), "duplicate recipe_id: " + recipe.recipe_id);
    recipeIds.add(recipe.recipe_id);
    assert(typeof recipe.recipe_name === "string" && recipe.recipe_name.trim(), "recipe " + recipe.recipe_id + " needs a recipe_name");
    assert(isSafeInt(recipe.menu_price_minor, 1), "recipe " + recipe.recipe_id + " menu_price_minor must be greater than zero");
    assert(Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0 && recipe.ingredients.length <= 100, "recipe " + recipe.recipe_id + " needs 1 to 100 ingredients");
    const componentIds = new Set();

    for (const [lineIndex, line] of recipe.ingredients.entries()) {
      assert(isObject(line), "recipe " + recipe.recipe_id + " ingredient " + lineIndex + " must be an object");
      assert(typeof line.ingredient_id === "string" && line.ingredient_id.trim(), "recipe " + recipe.recipe_id + " ingredient " + lineIndex + " needs an ingredient_id");
      assert(!componentIds.has(line.ingredient_id), "duplicate ingredient " + line.ingredient_id + " in recipe " + recipe.recipe_id);
      componentIds.add(line.ingredient_id);
      assert(typeof line.ingredient_name === "string" && line.ingredient_name.trim(), "ingredient " + line.ingredient_id + " needs a name");
      assert(unitInfo(line.unit), "ingredient " + line.ingredient_id + " has an unsupported recipe unit: " + line.unit);
      assert(isPositiveNumber(line.quantity_per_portion), "ingredient " + line.ingredient_id + " quantity_per_portion must be positive");
      assert(isPositiveNumber(line.edible_yield_pct) && line.edible_yield_pct <= 100, "ingredient " + line.ingredient_id + " edible_yield_pct must be between 0 and 100");
    }
  }
  return true;
}

export function evaluateMenu(input, costSnapshot) {
  validateMenuInput(input);
  assert(isObject(costSnapshot) && Array.isArray(costSnapshot.ingredients), "A verified ingredient cost snapshot is required");
  assert(costSnapshot.currency === input.currency, "Menu and purchase receipt currencies do not match");
  const exact = input.contract === EXACT_MARGIN_CONTRACT;
  const costMap = new Map();
  for (const cost of costSnapshot.ingredients) {
    assert(typeof cost.ingredient_id === "string", "Cost snapshot contains an invalid ingredient_id");
    assert(!costMap.has(cost.ingredient_id), "Cost snapshot has duplicate ingredient " + cost.ingredient_id);
    assert(isPositiveNumber(cost.unit_cost_minor) || cost.unit_cost_minor === 0, "Cost snapshot has an invalid unit cost for " + cost.ingredient_id);
    assert(unitInfo(cost.unit), "Cost snapshot has an unsupported purchase unit for " + cost.ingredient_id);
    if (exact) {
      assert(isSafeInt(cost.landed_total_minor) && isPositiveNumber(cost.units_delivered) &&
        isSafeInt(cost.packs_ordered, 1) && isPositiveNumber(cost.pack_units) &&
        cost.packs_ordered * cost.pack_units === cost.units_delivered &&
        cost.landed_total_minor / cost.units_delivered === cost.unit_cost_minor,
      "Cost snapshot has inconsistent exact price inputs for " + cost.ingredient_id);
    }
    costMap.set(cost.ingredient_id, cost);
  }

  const results = [];
  for (const recipe of input.recipes) {
    let totalCost = 0;
    const ingredients = [];
    const missing = [];

    for (const item of recipe.ingredients) {
      const cost = costMap.get(item.ingredient_id);
      if (!cost) {
        missing.push({ingredient_id:item.ingredient_id, ingredient_name:item.ingredient_name, reason:"NO_PURCHASE_COST_IN_RECEIPT"});
        continue;
      }
      const purchaseUnit = unitInfo(cost.unit);
      const recipeUnit = unitInfo(item.unit);
      if (purchaseUnit.dimension !== recipeUnit.dimension) {
        missing.push({ingredient_id:item.ingredient_id, ingredient_name:item.ingredient_name, reason:"UNIT_DIMENSION_MISMATCH", purchase_unit:cost.unit, recipe_unit:item.unit});
        continue;
      }
      const baseRate = cost.unit_cost_minor / purchaseUnit.factor;
      const recipeQuantityBase = item.quantity_per_portion * recipeUnit.factor;
      const lineCost = exact ? exactLineCost(cost, item, purchaseUnit, recipeUnit) :
        Math.round(baseRate * recipeQuantityBase / (item.edible_yield_pct / 100));
      assert(Number.isSafeInteger(lineCost) && lineCost >= 0, "Ingredient " + item.ingredient_id + " cost exceeds the safe integer range");
      totalCost += lineCost;
      assert(Number.isSafeInteger(totalCost), "Recipe " + recipe.recipe_id + " cost exceeds the safe integer range");
      ingredients.push({
        ingredient_id:item.ingredient_id,
        ingredient_name:item.ingredient_name,
        recipe_quantity:item.quantity_per_portion,
        recipe_unit:item.unit,
        edible_yield_pct:item.edible_yield_pct,
        unit_cost_minor:cost.unit_cost_minor,
        purchase_unit:cost.unit,
        purchase_supplier:cost.supplier,
        purchase_quote_id:cost.quote_id,
        source_reference:cost.source_reference || null,
        line_cost_minor:lineCost
      });
    }

    if (missing.length) {
      results.push({
        recipe_id:recipe.recipe_id,
        recipe_name:recipe.recipe_name,
        menu_price_minor:recipe.menu_price_minor,
        status:"MISSING_COSTS",
        missing,
        ingredients,
        cost_per_portion_minor:null,
        food_cost_pct:null,
        ingredient_margin_minor:null,
        ingredient_margin_pct:null,
        target_menu_price_minor:null,
        price_gap_minor:null
      });
      continue;
    }

    const foodCostPct = (totalCost / recipe.menu_price_minor) * 100;
    const [targetPct, targetScale] = decimalRatio(input.target_food_cost_pct);
    const targetNumerator = BigInt(totalCost) * 100n * targetScale;
    const rounding = BigInt(input.price_rounding_minor);
    const targetDenominator = targetPct * rounding;
    const targetPrice = exact ?
      checkedInteger(((targetNumerator + targetDenominator - 1n) / targetDenominator) * rounding, "Recipe target price") :
      Math.ceil(totalCost / (input.target_food_cost_pct / 100) / input.price_rounding_minor) * input.price_rounding_minor;
    const ingredientMargin = recipe.menu_price_minor - totalCost;
    const aboveTarget = exact ? targetNumerator > BigInt(recipe.menu_price_minor) * targetPct : foodCostPct > input.target_food_cost_pct;
    const status = aboveTarget ? "PRICE_REVIEW" : "ON_TARGET";
    results.push({
      recipe_id:recipe.recipe_id,
      recipe_name:recipe.recipe_name,
      menu_price_minor:recipe.menu_price_minor,
      status,
      missing:[],
      ingredients,
      cost_per_portion_minor:totalCost,
      food_cost_pct:Number(foodCostPct.toFixed(2)),
      ingredient_margin_minor:ingredientMargin,
      ingredient_margin_pct:Number((ingredientMargin / recipe.menu_price_minor * 100).toFixed(2)),
      target_menu_price_minor:targetPrice,
      price_gap_minor:targetPrice - recipe.menu_price_minor
    });
  }

  const complete = results.filter((recipe) => recipe.status !== "MISSING_COSTS");
  const incomplete = results.filter((recipe) => recipe.status === "MISSING_COSTS");
  return {
    contract:reportContract(input),
    as_of:input.as_of,
    currency:input.currency,
    target_food_cost_pct:input.target_food_cost_pct,
    price_rounding_minor:input.price_rounding_minor,
    recipe_count:results.length,
    complete_recipe_count:complete.length,
    missing_cost_recipe_count:incomplete.length,
    price_review_count:results.filter((recipe) => recipe.status === "PRICE_REVIEW").length,
    total_cost_per_portion_minor:exact ?
      checkedInteger(complete.reduce((sum, recipe) => sum + BigInt(recipe.cost_per_portion_minor), 0n), "Combined cost") :
      complete.reduce((sum, recipe) => sum + recipe.cost_per_portion_minor, 0),
    recipes:results
  };
}

export function compareCostSnapshots(previous, current) {
  if (!previous || !current || !Array.isArray(previous.ingredients) || !Array.isArray(current.ingredients)) return [];
  if (previous.currency !== current.currency || previous.tax_basis !== current.tax_basis) return [];
  const oldMap = new Map(previous.ingredients.map((item) => [item.ingredient_id, item]));
  const changes = [];
  for (const item of current.ingredients) {
    const old = oldMap.get(item.ingredient_id);
    if (!old) continue;
    const oldUnit = unitInfo(old.unit);
    const newUnit = unitInfo(item.unit);
    if (!oldUnit || !newUnit || oldUnit.dimension !== newUnit.dimension) continue;
    const oldBaseRate = old.unit_cost_minor / oldUnit.factor;
    const newBaseRate = item.unit_cost_minor / newUnit.factor;
    const delta = newBaseRate - oldBaseRate;
    changes.push({
      ingredient_id:item.ingredient_id,
      name:item.name,
      base_unit:newUnit.base_unit,
      unit:item.unit,
      previous_cost_minor_per_base_unit:Number(oldBaseRate.toFixed(6)),
      current_cost_minor_per_base_unit:Number(newBaseRate.toFixed(6)),
      delta_minor_per_base_unit:Number(delta.toFixed(6)),
      previous_cost_minor_per_unit:Number((oldBaseRate * newUnit.factor).toFixed(6)),
      current_cost_minor_per_unit:Number((newBaseRate * newUnit.factor).toFixed(6)),
      change_pct:oldBaseRate === 0 ? null : Number((delta / oldBaseRate * 100).toFixed(2)),
      previous_supplier:old.supplier,
      current_supplier:item.supplier
    });
  }
  return changes;
}

export async function createMarginReport(input, costSnapshot, options = {}) {
  const evaluation = evaluateMenu(input, costSnapshot);
  const payload = {
    contract:reportContract(input),
    created_at:options.created_at || new Date().toISOString(),
    source_receipt_digest:costSnapshot.source_receipt_digest,
    source_receipt_policy_status:costSnapshot.source_receipt_policy_status,
    source_receipt_as_of:costSnapshot.as_of,
    input,
    cost_snapshot:costSnapshot,
    evaluation
  };
  return {...payload, digest:await sha256Hex(payload)};
}

export async function verifyMarginReport(report) {
  if (!isObject(report) || ![REPORT_CONTRACT, EXACT_REPORT_CONTRACT].includes(report.contract)) {
    return {valid:false, integrity_valid:false, recalculation_matches:false, errors:["UNSUPPORTED_REPORT_CONTRACT"]};
  }
  const {digest, ...payload} = report;
  const errors = [];
  let integrityValid = false;
  if (report.source_receipt_digest !== report.cost_snapshot?.source_receipt_digest) errors.push("SOURCE_RECEIPT_REFERENCE_MISMATCH");
  if (report.source_receipt_policy_status !== report.cost_snapshot?.source_receipt_policy_status) errors.push("SOURCE_POLICY_REFERENCE_MISMATCH");
  try {
    integrityValid = typeof digest === "string" && /^[a-f0-9]{64}$/.test(digest) && (await sha256Hex(payload)) === digest;
  } catch (error) {
    errors.push("DIGEST_CHECK_ERROR: " + error.message);
  }
  if (!integrityValid) errors.push("DIGEST_MISMATCH");
  let recalculationMatches = false;
  try {
    assert(report.contract === reportContract(report.input), "Report and input contract versions do not match");
    const recalculated = evaluateMenu(report.input, report.cost_snapshot);
    recalculationMatches = canonicalJson(recalculated) === canonicalJson(report.evaluation);
  } catch (error) {
    errors.push("RECALCULATION_ERROR: " + error.message);
  }
  if (!recalculationMatches) errors.push("RECALCULATION_MISMATCH");
  return {valid:integrityValid && recalculationMatches && errors.length === 0, integrity_valid:integrityValid, recalculation_matches:recalculationMatches, errors};
}

export const KITCHEN_MARGIN_CONTRACT = CONTRACT;
export const KITCHEN_MARGIN_REPORT_CONTRACT = REPORT_CONTRACT;
