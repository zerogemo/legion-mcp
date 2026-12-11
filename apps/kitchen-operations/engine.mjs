import { calculateDemand, createDemandReport } from "../kitchen-demand-planner/engine.mjs";
import { canonicalJson, createReceipt, evaluateDecision, sha256Hex } from "../purchase-desk/engine.mjs";
import { createMarginReport, deriveIngredientCosts, EXACT_MARGIN_CONTRACT } from "../kitchen-margin-watch/engine.mjs";

export const SCENARIO = "legion-kitchen-scenario/1";
const REPORT = "legion-kitchen-operations-report/1";
const SCENARIO_FIELDS = new Set(["contract", "demand", "quotes", "target_food_cost_pct", "price_rounding_minor"]);

export async function runKitchenScenario(input, { created_at = new Date().toISOString(), approval = null } = {}) {
  input = structuredClone(input);
  if (input?.contract !== SCENARIO || !Array.isArray(input.quotes) || input.quotes.length > 1500) {
    throw new Error("Unsupported kitchen scenario or quote list");
  }
  if (Object.keys(input).some((key) => !SCENARIO_FIELDS.has(key))) throw new Error("Unknown kitchen scenario field");
  if (typeof input.target_food_cost_pct !== "number" || !(input.target_food_cost_pct > 0 && input.target_food_cost_pct < 100)) {
    throw new Error("Invalid target_food_cost_pct");
  }
  if (!Number.isSafeInteger(input.price_rounding_minor) || input.price_rounding_minor < 1 || input.price_rounding_minor > 10000) {
    throw new Error("Invalid price_rounding_minor");
  }
  if (new Set(input.quotes.map((quote) => quote?.id)).size !== input.quotes.length) throw new Error("Duplicate quote ID");
  const demand = calculateDemand(input.demand);
  const knownItems = new Set(demand.lines.map((line) => line.ingredient_id));
  if (input.quotes.some((quote) => !knownItems.has(quote?.item_id))) throw new Error("Quote references an unknown ingredient");

  const demandReport = await createDemandReport(input.demand, { created_at });
  let purchase = null;
  let margin = null;
  if (demand.purchase_request) {
    const requested = new Set(demand.purchase_request.items.map((item) => item.id));
    const purchaseInput = { ...demand.purchase_request, quotes: input.quotes.filter((quote) => requested.has(quote.item_id)) };
    const decision = evaluateDecision(purchaseInput);
    if (approval && decision.policy_status === "BLOCKED") throw new Error("Blocked decisions cannot be acknowledged");
    purchase = await createReceipt(purchaseInput, { created_at, approval });
    if (decision.policy_status !== "BLOCKED") {
      const snapshot = await deriveIngredientCosts(purchase);
      const marginInput = {
        contract: EXACT_MARGIN_CONTRACT,
        as_of: input.demand.as_of,
        currency: input.demand.currency,
        target_food_cost_pct: input.target_food_cost_pct,
        price_rounding_minor: input.price_rounding_minor,
        recipes: input.demand.recipes
      };
      margin = await createMarginReport(marginInput, snapshot, { created_at });
    }
  } else if (approval) {
    throw new Error("A purchase recommendation is required before acknowledgement");
  }
  const payload = { contract: REPORT, created_at, input, demand: demandReport, purchase, margin };
  return { ...payload, digest: await sha256Hex(payload) };
}

export async function verifyKitchenScenario(report) {
  try {
    if (report?.contract !== REPORT) return false;
    const recreated = await runKitchenScenario(report.input, {
      created_at: report.created_at,
      approval: report.purchase?.approval ?? null
    });
    return canonicalJson(recreated) === canonicalJson(report);
  } catch {
    return false;
  }
}
