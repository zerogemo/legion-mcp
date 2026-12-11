import {
  createReceipt,
  evaluateDecision,
  verifyReceipt,
  canonicalJson
} from "../purchase-desk/engine.mjs";
import { parseQuoteCsv } from "../purchase-desk/csv.mjs";
import {
  calculateDemand,
  createDemandReport,
  verifyDemandReport
} from "../kitchen-demand-planner/engine.mjs";
import { parseSalesPlanCsv, parseStockCsv } from "../kitchen-demand-planner/csv.mjs";
import {
  createMarginReport,
  deriveIngredientCosts,
  evaluateMenu,
  verifyMarginReport
} from "../kitchen-margin-watch/engine.mjs";
import { parseRecipeCsv } from "../kitchen-margin-watch/recipe-csv.mjs";

const MAX_CSV_CHARS = 2_000_000;
const CYCLE_CONTRACT = "legion-kitchen-procurement-cycle/1";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function requireCsv(value, name, optional = false) {
  if (optional && (value === undefined || value === null || value === "")) return "";
  assert(typeof value === "string", `${name} must be CSV text`);
  assert(value.length > 0, `${name} is required`);
  assert(value.length <= MAX_CSV_CHARS, `${name} exceeds the 2 MB text limit`);
  return value;
}

function validateCycleInput(input) {
  assert(input !== null && typeof input === "object" && !Array.isArray(input), "Cycle input must be an object");
  assert(typeof input.request_id === "string" && input.request_id.trim().length > 0, "request_id is required");
  assert(input.request_id.trim().length <= 120, "request_id must be at most 120 characters");
  const hasTimezone = typeof input.created_at === "string" &&
    /(?:Z|[+-]\d{2}:\d{2})$/.test(input.created_at);
  assert(hasTimezone && Number.isFinite(Date.parse(input.created_at)), "created_at must be a valid ISO 8601 timestamp with timezone");

  requireCsv(input.recipes_csv, "recipes_csv");
  requireCsv(input.sales_plan_csv, "sales_plan_csv");
  requireCsv(input.stock_csv, "stock_csv");
  requireCsv(input.quotes_csv, "quotes_csv", true);
}

/**
 * Run one local recipe-to-demand-to-procurement-to-margin cycle.
 *
 * The exact same function is used by the local MCP server and the browser UI.
 * CSV is passed as text; this module never accesses the filesystem or network.
 */
export async function runKitchenProcurementCycleFromCsv(input) {
  validateCycleInput(input);

  const parsedMenuRecipes = parseRecipeCsv(input.recipes_csv);
  const demandRecipes = parsedMenuRecipes.map(({ recipe_id, recipe_name, ingredients }) => ({
    recipe_id,
    recipe_name,
    ingredients
  }));
  const sales_plan = parseSalesPlanCsv(input.sales_plan_csv, demandRecipes);
  const stock = parseStockCsv(input.stock_csv, demandRecipes);

  const demandInput = {
    contract: "legion-kitchen-demand/1",
    as_of: input.as_of,
    currency: input.currency,
    tax_basis: input.tax_basis,
    request_id: input.request_id,
    budget_minor: input.budget_minor,
    approval_threshold_minor: input.approval_threshold_minor,
    min_comparable_quotes: input.min_comparable_quotes,
    max_delivery_days: input.max_delivery_days,
    allowed_suppliers: input.allowed_suppliers,
    safety_buffer_pct: input.safety_buffer_pct,
    recipes: demandRecipes,
    sales_plan,
    stock
  };

  const demandCalculation = calculateDemand(demandInput);
  const demandReport = await createDemandReport(demandInput, { created_at: input.created_at });
  const demandVerification = await verifyDemandReport(demandReport);

  const base = {
    contract: CYCLE_CONTRACT,
    created_at: input.created_at,
    demand: {
      normalized_input: demandInput,
      calculation: demandCalculation,
      report: demandReport,
      verification: demandVerification
    },
    purchase: null,
    menu: null,
    human_gate: {
      required: true,
      approval: null,
      purchase_order_created: false,
      payment_executed: false,
      instruction: "Review original supplier documents and authorize any order through the existing human-controlled process."
    },
    warnings: []
  };

  if (!demandVerification.valid) {
    return {
      ...base,
      status: "DEMAND_REPORT_INVALID",
      warnings: ["DEMAND_REPORT_INTEGRITY_OR_RECALCULATION_FAILED"],
      next_step: "Do not use the demand result. Investigate the report verification failure before rerunning."
    };
  }

  if (demandCalculation.status === "INCOMPLETE_STOCK") {
    return {
      ...base,
      status: "BLOCKED_INCOMPLETE_STOCK",
      next_step: "Correct every missing or incompatible physical stock row, then rerun the cycle."
    };
  }

  if (demandCalculation.status === "STOCK_SUFFICIENT" || !demandCalculation.purchase_request) {
    return {
      ...base,
      status: "NO_REORDER_REQUIRED",
      next_step: "No purchase request was generated. Menu costing requires an existing verified purchase receipt."
    };
  }

  if (!input.quotes_csv || !input.quotes_csv.trim()) {
    return {
      ...base,
      status: "QUOTES_REQUIRED",
      purchase_request: demandCalculation.purchase_request,
      next_step: "Supply a supplier quote CSV containing offers for the reorder item IDs only."
    };
  }

  const purchaseRequest = demandCalculation.purchase_request;
  const quotes = parseQuoteCsv(input.quotes_csv, purchaseRequest.items, {
    currency: purchaseRequest.request.currency,
    tax_basis: purchaseRequest.request.tax_basis
  });
  const purchaseInput = {
    ...purchaseRequest,
    quotes
  };
  const purchaseEvaluation = evaluateDecision(purchaseInput);
  const purchaseReceipt = await createReceipt(purchaseInput, { created_at: input.created_at });
  const purchaseVerification = await verifyReceipt(purchaseReceipt);
  const purchaseBase = {
    normalized_input: purchaseInput,
    evaluation: purchaseEvaluation,
    receipt: purchaseReceipt,
    verification: purchaseVerification
  };

  if (!purchaseVerification.valid || purchaseEvaluation.policy_status === "BLOCKED") {
    return {
      ...base,
      status: "PURCHASE_POLICY_BLOCKED",
      purchase: purchaseBase,
      warnings: ["PURCHASE_POLICY_BLOCKED"],
      next_step: "Resolve excluded or non-comparable supplier offers and review the policy result. No purchase was approved."
    };
  }

  let costSnapshot;
  try {
    costSnapshot = await deriveIngredientCosts(purchaseReceipt);
  } catch (error) {
    return {
      ...base,
      status: "NO_USABLE_PURCHASE_COSTS",
      purchase: purchaseBase,
      warnings: [
        "NO_USABLE_PURCHASE_COST_SNAPSHOT",
        error instanceof Error ? error.message : "Cost derivation failed."
      ],
      next_step: "Obtain at least one valid selected supplier quote before running menu costing."
    };
  }

  const menuInput = {
    contract: "legion-kitchen-margin/1",
    as_of: input.as_of,
    currency: input.currency,
    target_food_cost_pct: input.target_food_cost_pct,
    price_rounding_minor: input.price_rounding_minor,
    recipes: parsedMenuRecipes
  };
  const menuEvaluation = evaluateMenu(menuInput, costSnapshot);
  const marginReport = await createMarginReport(menuInput, costSnapshot, { created_at: input.created_at });
  const marginVerification = await verifyMarginReport(marginReport);
  const costSnapshotMatches =
    canonicalJson(costSnapshot) === canonicalJson(marginReport.cost_snapshot) &&
    marginReport.source_receipt_digest === purchaseReceipt.digest;

  const menuVerification = {
    valid: marginVerification.valid && costSnapshotMatches && purchaseVerification.valid,
    margin_report_valid: marginVerification.valid,
    purchase_receipt_valid: purchaseVerification.valid,
    source_cost_snapshot_matches: costSnapshotMatches,
    errors: [
      ...marginVerification.errors,
      ...(costSnapshotMatches ? [] : ["SOURCE_COST_SNAPSHOT_MISMATCH"])
    ]
  };

  const missingCostRecipes = menuEvaluation.recipes
    .filter((recipe) => recipe.status === "MISSING_COSTS")
    .map((recipe) => ({ recipe_id: recipe.recipe_id, missing: recipe.missing }));

  const warnings = [
    ...(purchaseEvaluation.policy_status === "APPROVAL_REQUIRED" ? ["HUMAN_APPROVAL_REQUIRED"] : []),
    ...(missingCostRecipes.length ? ["MISSING_MENU_COSTS"] : [])
  ];

  if (!menuVerification.valid) {
    return {
      ...base,
      status: "MARGIN_REPORT_INVALID",
      purchase: purchaseBase,
      menu: {
        normalized_input: menuInput,
        cost_snapshot: costSnapshot,
        evaluation: menuEvaluation,
        report: marginReport,
        verification: menuVerification
      },
      warnings: [...warnings, "MARGIN_REPORT_INTEGRITY_OR_SOURCE_LINK_FAILED"],
      missing_cost_recipes: missingCostRecipes,
      next_step: "Do not rely on the menu margin result. Investigate the failed report or source-receipt verification."
    };
  }

  return {
    ...base,
    status: "READY_FOR_HUMAN_REVIEW",
    purchase: purchaseBase,
    menu: {
      normalized_input: menuInput,
      cost_snapshot: costSnapshot,
      evaluation: menuEvaluation,
      report: marginReport,
      verification: menuVerification
    },
    warnings,
    missing_cost_recipes: missingCostRecipes,
    next_step: "Review the supplier source documents and the unapproved decision receipt. Missing menu costs require a separate verified source; this cycle did not authorize or place an order."
  };
}
