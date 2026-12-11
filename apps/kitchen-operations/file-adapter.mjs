import { parseRecipeCsv } from "../kitchen-margin-watch/recipe-csv.mjs";
import { parseSalesPlanCsv, parseStockCsv } from "../kitchen-demand-planner/csv.mjs";
import { parseQuoteCsv } from "../purchase-desk/csv.mjs";
import { validateDemandInput } from "../kitchen-demand-planner/engine.mjs";
import { SCENARIO } from "./engine.mjs";

// A file adapter reads inputs only. It has no network, credentials or ordering capability.
export function scenarioFromCsv({ settings, recipeCsv, portionsCsv, stockCsv, quoteCsv }) {
  const { target_food_cost_pct, price_rounding_minor, ...parameters } = settings;
  const recipes = parseRecipeCsv(recipeCsv, parameters.currency);
  const sales_plan = parseSalesPlanCsv(portionsCsv, recipes);
  const stock = parseStockCsv(stockCsv, recipes);
  const demand = { ...parameters, recipes, sales_plan, stock };
  validateDemandInput(demand);
  const items = stock.map((line) => ({ id:line.ingredient_id, unit:line.unit }));
  const quotes = parseQuoteCsv(quoteCsv, items, parameters);
  return { contract: SCENARIO, demand, quotes, target_food_cost_pct, price_rounding_minor };
}
