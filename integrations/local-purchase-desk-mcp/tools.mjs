import * as z from "zod/v4";

import {
  createReceipt,
  evaluateDecision,
  verifyReceipt,
  canonicalJson
} from "../../apps/purchase-desk/engine.mjs";
import {
  calculateDemand,
  createDemandReport,
  verifyDemandReport
} from "../../apps/kitchen-demand-planner/engine.mjs";
import {
  deriveIngredientCosts,
  evaluateMenu,
  createMarginReport,
  verifyMarginReport
} from "../../apps/kitchen-margin-watch/engine.mjs";
import { parseQuoteCsv } from "../../apps/purchase-desk/csv.mjs";
import { parseSalesPlanCsv, parseStockCsv } from "../../apps/kitchen-demand-planner/csv.mjs";
import { parseRecipeCsv } from "../../apps/kitchen-margin-watch/recipe-csv.mjs";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nullableMinor = z.number().int().min(0).nullable();
const nullableDays = z.number().int().min(0).nullable();
const currency = z.enum(["EUR", "GBP", "USD"]);
const taxBasis = z.enum(["ex_vat", "inc_vat", "no_tax"]);

const timestampWithZone = z.string().refine((value) => {
  const hasZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
  return hasZone && Number.isFinite(Date.parse(value));
}, "created_at must be a valid ISO 8601 timestamp with a timezone");

export const purchaseDeskInputSchema = z.object({
  contract: z.literal("legion-purchase-desk-input/1"),
  as_of: DATE,
  request: z.object({
    id: z.string().trim().min(1).max(120),
    currency,
    tax_basis: taxBasis,
    budget_minor: nullableMinor,
    approval_threshold_minor: nullableMinor,
    min_comparable_quotes: z.number().int().min(1).max(15),
    max_delivery_days: nullableDays,
    allowed_suppliers: z.array(z.string().trim().min(1)),
    description: z.string().optional()
  }).strict(),
  items: z.array(z.object({
    id: z.string().trim().min(1),
    description: z.string().trim().min(1),
    quantity: z.number().finite().positive(),
    unit: z.string().trim().min(1)
  }).strict()).min(1).max(100),
  quotes: z.array(z.object({
    id: z.string().trim().min(1),
    item_id: z.string().trim().min(1),
    supplier: z.string().trim().min(1),
    currency,
    tax_basis: taxBasis,
    pack_units: z.number().finite().positive(),
    pack_unit: z.string().trim().min(1),
    price_per_pack_minor: z.number().int().min(0),
    minimum_packs: z.number().int().min(1),
    pack_increment: z.number().int().min(1),
    available_packs: z.number().int().min(0).nullable(),
    shipping_minor: nullableMinor,
    fees_minor: nullableMinor,
    delivery_days: nullableDays,
    valid_until: DATE.nullable(),
    source_reference: z.string().optional()
  }).strict())
}).strict();

const demandInputSchema = z.object({
  contract: z.literal("legion-kitchen-demand/1"),
  as_of: DATE,
  currency,
  tax_basis: taxBasis,
  request_id: z.string().trim().min(1).max(120),
  budget_minor: nullableMinor,
  approval_threshold_minor: nullableMinor,
  min_comparable_quotes: z.number().int().min(1).max(15),
  max_delivery_days: nullableDays,
  allowed_suppliers: z.array(z.string().trim().min(1)),
  safety_buffer_pct: z.number().finite().min(0).max(100),
  recipes: z.array(z.object({
    recipe_id: z.string().trim().min(1),
    recipe_name: z.string().trim().min(1),
    ingredients: z.array(z.object({
      ingredient_id: z.string().trim().min(1),
      ingredient_name: z.string().trim().min(1),
      unit: z.string().trim().min(1),
      quantity_per_portion: z.number().finite().positive(),
      edible_yield_pct: z.number().finite().positive().max(100)
    }).strict()).min(1).max(100)
  }).strict()).min(1).max(500),
  sales_plan: z.array(z.object({
    recipe_id: z.string().trim().min(1),
    portions: z.number().int().min(0)
  }).strict()),
  stock: z.array(z.object({
    ingredient_id: z.string().trim().min(1),
    ingredient_name: z.string().trim().min(1),
    on_hand: z.number().finite().min(0),
    safety_stock: z.number().finite().min(0),
    unit: z.string().trim().min(1)
  }).strict())
}).strict();

const menuInputSchema = z.object({
  contract: z.literal("legion-kitchen-margin/1"),
  as_of: DATE,
  currency,
  target_food_cost_pct: z.number().finite().positive().max(99.999999),
  price_rounding_minor: z.number().int().min(1).max(10_000),
  recipes: z.array(z.object({
    recipe_id: z.string().trim().min(1),
    recipe_name: z.string().trim().min(1),
    menu_price_minor: z.number().int().min(1),
    ingredients: z.array(z.object({
      ingredient_id: z.string().trim().min(1),
      ingredient_name: z.string().trim().min(1),
      unit: z.string().trim().min(1),
      quantity_per_portion: z.number().finite().positive(),
      edible_yield_pct: z.number().finite().positive().max(100)
    }).strict()).min(1).max(100)
  }).strict()).min(1).max(500)
}).strict();

const csvText = z.string().max(2_000_000, "CSV input exceeds the 2 MB limit");

const purchaseRequestSchema = z.object({
  id: z.string().trim().min(1).max(120),
  currency,
  tax_basis: taxBasis,
  budget_minor: nullableMinor,
  approval_threshold_minor: nullableMinor,
  min_comparable_quotes: z.number().int().min(1).max(15),
  max_delivery_days: nullableDays,
  allowed_suppliers: z.array(z.string().trim().min(1)),
  description: z.string().optional()
}).strict();

const purchaseItemsSchema = z.array(z.object({
  id: z.string().trim().min(1),
  description: z.string().trim().min(1),
  quantity: z.number().finite().positive(),
  unit: z.string().trim().min(1)
}).strict()).min(1).max(100);

const demandCsvInputSchema = z.object({
  as_of: DATE,
  currency,
  tax_basis: taxBasis,
  request_id: z.string().trim().min(1).max(120),
  budget_minor: nullableMinor,
  approval_threshold_minor: nullableMinor,
  min_comparable_quotes: z.number().int().min(1).max(15),
  max_delivery_days: nullableDays,
  allowed_suppliers: z.array(z.string().trim().min(1)),
  safety_buffer_pct: z.number().finite().min(0).max(100),
  recipes_csv: csvText,
  sales_plan_csv: csvText,
  stock_csv: csvText
}).strict();

const purchaseCsvInputSchema = z.object({
  as_of: DATE,
  request: purchaseRequestSchema,
  items: purchaseItemsSchema,
  quotes_csv: csvText
}).strict();

const menuCsvInputSchema = z.object({
  as_of: DATE,
  currency,
  target_food_cost_pct: z.number().finite().positive().max(99.999999),
  price_rounding_minor: z.number().int().min(1).max(10_000),
  recipes_csv: csvText
}).strict();

const operationsCycleCsvInputSchema = z.object({
  as_of: DATE,
  request_id: z.string().trim().min(1).max(120),
  currency,
  tax_basis: taxBasis,
  budget_minor: nullableMinor,
  approval_threshold_minor: nullableMinor,
  min_comparable_quotes: z.number().int().min(1).max(15),
  max_delivery_days: nullableDays,
  allowed_suppliers: z.array(z.string().trim().min(1)),
  safety_buffer_pct: z.number().finite().min(0).max(100),
  target_food_cost_pct: z.number().finite().positive().max(99.999999),
  price_rounding_minor: z.number().int().min(1).max(10_000),
  created_at: timestampWithZone,
  recipes_csv: csvText,
  sales_plan_csv: csvText,
  stock_csv: csvText,
  quotes_csv: csvText.optional()
}).strict();

const receiptSchema = z.record(z.string(), z.unknown());
const reportSchema = z.record(z.string(), z.unknown());
const outputSchema = z.record(z.string(), z.unknown());

function toolError(error) {
  const message = error instanceof Error ? error.message : "The local LEGION operation failed.";
  return {
    isError: true,
    content: [{ type: "text", text: message }]
  };
}

function toolResult(value) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    structuredContent: value
  };
}

function register(server, name, title, description, inputSchema, handler) {
  server.registerTool(
    name,
    {
      title,
      description,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        destructiveHint: false,
        openWorldHint: false
      }
    },
    async (args) => {
      try {
        return toolResult(await handler(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

/**
 * Register the local procurement, kitchen demand and margin tools.
 * The server object is supplied by the official MCP TypeScript SDK.
 */
export function registerLocalOperationsTools(server) {
  register(
    server,
    "evaluate_purchase_request",
    "Evaluate a private purchase request",
    "Run the local LEGION Purchase Desk engine against a complete legion-purchase-desk-input/1 request. Returns a deterministic recommendation, comparable quotes, explicit exclusions and policy status. Unknown shipping, fees or stock are excluded rather than treated as zero. Runs locally; no quote data is sent to LEGION.",
    z.object({
      input: purchaseDeskInputSchema.describe("Complete Purchase Desk input contract.")
    }).strict(),
    async ({ input }) => evaluateDecision(input)
  );

  register(
    server,
    "create_purchase_receipt",
    "Create a recalculable decision receipt",
    "Create an integrity-digested legion-purchase-decision/1 receipt from a complete local Purchase Desk input. Provide created_at explicitly so the same input produces the same receipt. The approval field is always null; this tool cannot approve a purchase or sign for a person. The receipt is returned to the MCP client and is not written to disk.",
    z.object({
      input: purchaseDeskInputSchema.describe("Complete Purchase Desk input contract."),
      created_at: timestampWithZone.describe("Explicit ISO 8601 timestamp with timezone; required for deterministic receipt creation.")
    }).strict(),
    async ({ input, created_at }) => createReceipt(input, { created_at })
  );

  register(
    server,
    "verify_purchase_receipt",
    "Verify a decision receipt",
    "Verify the receipt digest and independently recalculate the evaluation. A valid hash does not authenticate a supplier, the source quote, the operator or the approval authority.",
    z.object({
      receipt: receiptSchema.describe("A complete legion-purchase-decision/1 receipt.")
    }).strict(),
    async ({ receipt }) => verifyReceipt(receipt)
  );

  register(
    server,
    "calculate_kitchen_demand",
    "Calculate recipe-driven kitchen demand",
    "Calculate aggregate ingredient requirements from recipes, planned portions, a physical stock snapshot, edible yield and a safety buffer. Returns a Purchase Desk request only when every required stock line is present and unit-compatible. Missing stock is not zero. No POS/ERP data is fetched and no purchase is placed.",
    z.object({
      input: demandInputSchema.describe("Complete legion-kitchen-demand/1 input with recipes, sales_plan and physical stock.")
    }).strict(),
    async ({ input }) => calculateDemand(input)
  );

  register(
    server,
    "create_kitchen_demand_report",
    "Create a verifiable kitchen demand report",
    "Create a SHA-256 digested legion-kitchen-demand-report/1 report. Provide an explicit timestamp to make the report reproducible. It records the input and calculated demand; it does not verify the physical stock count or place an order.",
    z.object({
      input: demandInputSchema,
      created_at: timestampWithZone
    }).strict(),
    async ({ input, created_at }) => createDemandReport(input, { created_at })
  );

  register(
    server,
    "verify_kitchen_demand_report",
    "Verify a kitchen demand report",
    "Check the report digest and recalculate the demand from its embedded input. This verifies consistency of the supplied report, not the truth of the physical stock snapshot or sales forecast.",
    z.object({
      report: reportSchema.describe("A complete legion-kitchen-demand-report/1 report.")
    }).strict(),
    async ({ report }) => verifyDemandReport(report)
  );

  register(
    server,
    "evaluate_kitchen_menu",
    "Evaluate recipe and menu costs",
    "Derive ingredient unit costs from a verified Purchase Desk receipt, then calculate recipe portion costs, food-cost percentages, ingredient margins and target menu prices. Missing costs and incompatible units remain explicit. This is ingredient-level analysis, not net profit or accounting.",
    z.object({
      purchase_receipt: receiptSchema.describe("A complete and recalculable legion-purchase-decision/1 receipt."),
      input: menuInputSchema.describe("Complete legion-kitchen-margin/1 menu and recipe input.")
    }).strict(),
    async ({ purchase_receipt, input }) => {
      const costSnapshot = await deriveIngredientCosts(purchase_receipt);
      const evaluation = evaluateMenu(input, costSnapshot);
      return {
        contract: "legion-local-kitchen-menu-result/1",
        source_receipt_digest: purchase_receipt.digest,
        cost_snapshot: costSnapshot,
        evaluation
      };
    }
  );

  register(
    server,
    "create_kitchen_margin_report",
    "Create a verifiable kitchen margin report",
    "Derive ingredient costs from a verified Purchase Desk receipt and create a digested legion-kitchen-margin-report/1 report. Supply an explicit timestamp for reproducible output. The report retains the cost snapshot and source receipt digest; keep the original receipt separately for source verification.",
    z.object({
      purchase_receipt: receiptSchema.describe("A complete and recalculable legion-purchase-decision/1 receipt."),
      input: menuInputSchema,
      created_at: timestampWithZone
    }).strict(),
    async ({ purchase_receipt, input, created_at }) => {
      const costSnapshot = await deriveIngredientCosts(purchase_receipt);
      return createMarginReport(input, costSnapshot, { created_at });
    }
  );

  register(
    server,
    "verify_kitchen_margin_report",
    "Verify a kitchen margin report and its source purchase receipt",
    "Verify the margin report digest and calculation, then independently derive the cost snapshot from the supplied Purchase Desk receipt and compare it to the report's embedded snapshot. This checks linkage to the supplied receipt digest but does not authenticate the supplier or the physical source documents.",
    z.object({
      purchase_receipt: receiptSchema.describe("The original Purchase Desk receipt used to derive costs."),
      report: reportSchema.describe("A complete legion-kitchen-margin-report/1 report.")
    }).strict(),
    async ({ purchase_receipt, report }) => {
      const purchaseVerification = await verifyReceipt(purchase_receipt);
      if (!purchaseVerification.valid) {
        return {
          valid: false,
          report_valid: false,
          source_receipt_valid: false,
          source_snapshot_matches: false,
          purchase_verification: purchaseVerification,
          report_verification: null,
          errors: ["SOURCE_PURCHASE_RECEIPT_INVALID"]
        };
      }

      const sourceSnapshot = await deriveIngredientCosts(purchase_receipt);
      const reportVerification = await verifyMarginReport(report);
      const sourceSnapshotMatches =
        canonicalJson(sourceSnapshot) === canonicalJson(report.cost_snapshot) &&
        report.source_receipt_digest === purchase_receipt.digest;

      const errors = [...reportVerification.errors];
      if (!sourceSnapshotMatches) errors.push("SOURCE_COST_SNAPSHOT_MISMATCH");

      return {
        valid: reportVerification.valid && sourceSnapshotMatches,
        report_valid: reportVerification.valid,
        source_receipt_valid: true,
        source_snapshot_matches: sourceSnapshotMatches,
        purchase_verification: purchaseVerification,
        report_verification: reportVerification,
        errors
      };
    }
  );

  register(
    server,
    "calculate_kitchen_demand_from_csv",
    "Calculate kitchen demand directly from CSV",
    "Parse operator-provided recipe, sales-plan and physical-stock CSV text locally, then run the existing kitchen demand engine. Missing recipes, forecast rows, stock rows or incompatible units are rejected or remain explicitly incomplete; missing stock is never zero. Returns normalized input and a Purchase Desk request only when stock is complete. CSV content is supplied by the MCP caller; the server does not read files or send data over the network.",
    z.object({
      input: demandCsvInputSchema.describe("CSV text and explicit policies for a legion-kitchen-demand/1 calculation.")
    }).strict(),
    async ({ input }) => {
      const parsedMenuRecipes = parseRecipeCsv(input.recipes_csv);
      const recipes = parsedMenuRecipes.map(({ recipe_id, recipe_name, ingredients }) => ({
        recipe_id,
        recipe_name,
        ingredients
      }));
      const sales_plan = parseSalesPlanCsv(input.sales_plan_csv, recipes);
      const stock = parseStockCsv(input.stock_csv, recipes);
      const normalizedInput = {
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
        recipes,
        sales_plan,
        stock
      };
      return {
        contract: "legion-local-kitchen-demand-csv-result/1",
        normalized_input: normalizedInput,
        calculation: calculateDemand(normalizedInput)
      };
    }
  );

  register(
    server,
    "evaluate_purchase_request_from_csv",
    "Evaluate supplier quotes directly from CSV",
    "Parse supplier quote CSV text locally against explicit purchase items, then run the existing Purchase Desk engine. Unknown shipping or fees remain null and are excluded from comparable offers rather than treated as zero. Returns normalized request input and the complete purchase comparison. CSV content is caller-supplied; the server does not read arbitrary files or contact suppliers.",
    z.object({
      input: purchaseCsvInputSchema.describe("Purchase request, item list and supplier quote CSV text.")
    }).strict(),
    async ({ input }) => {
      const quotes = parseQuoteCsv(input.quotes_csv, input.items, {
        currency: input.request.currency,
        tax_basis: input.request.tax_basis
      });
      const normalizedInput = {
        contract: "legion-purchase-desk-input/1",
        as_of: input.as_of,
        request: input.request,
        items: input.items,
        quotes
      };
      return {
        contract: "legion-local-purchase-csv-result/1",
        normalized_input: normalizedInput,
        evaluation: evaluateDecision(normalizedInput)
      };
    }
  );

  register(
    server,
    "evaluate_kitchen_menu_from_csv",
    "Evaluate menu costs directly from recipe CSV",
    "Parse recipe and menu-price CSV text locally, derive ingredient costs from a verified Purchase Desk receipt, then run the existing kitchen margin engine. Recipes with missing ingredient costs or incompatible units remain MISSING_COSTS; no zero-cost assumption is made. CSV content is supplied by the MCP caller and is not read from disk by this server.",
    z.object({
      purchase_receipt: receiptSchema.describe("A complete and recalculable legion-purchase-decision/1 receipt."),
      input: menuCsvInputSchema.describe("Menu policy and recipe CSV text.")
    }).strict(),
    async ({ purchase_receipt, input }) => {
      const recipes = parseRecipeCsv(input.recipes_csv);
      const normalizedInput = {
        contract: "legion-kitchen-margin/1",
        as_of: input.as_of,
        currency: input.currency,
        target_food_cost_pct: input.target_food_cost_pct,
        price_rounding_minor: input.price_rounding_minor,
        recipes
      };
      const costSnapshot = await deriveIngredientCosts(purchase_receipt);
      const evaluation = evaluateMenu(normalizedInput, costSnapshot);
      return {
        contract: "legion-local-kitchen-menu-csv-result/1",
        normalized_input: normalizedInput,
        source_receipt_digest: purchase_receipt.digest,
        cost_snapshot: costSnapshot,
        evaluation
      };
    }
  );

  register(
    server,
    "run_kitchen_procurement_cycle_from_csv",
    "Run the local kitchen procurement evidence cycle from CSV",
    "Orchestrate the existing LEGION engines in one local call: parse recipes, sales plan and physical stock CSV; calculate ingredient demand; stop if stock is incomplete or no reorder is required; parse supplier quote CSV for only the reorder items; compare quotes and create an unapproved, digest-protected purchase receipt; then derive costs from that verified receipt and create a source-linked menu margin report. Missing freight/fees remain unknown, missing ingredient costs remain explicit. All CSV is supplied as caller text. The tool never reads filesystem paths, contacts suppliers, approves a purchase, creates an order or executes payment.",
    z.object({
      input: operationsCycleCsvInputSchema.describe("Recipe, forecast, stock and supplier quote CSV text plus explicit procurement and menu policies.")
    }).strict(),
    async ({ input }) => {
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
        contract: "legion-kitchen-procurement-cycle/1",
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
          instruction: "Review source documents and authorize any order in the existing human-controlled process."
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
          warnings: ["NO_USABLE_PURCHASE_COST_SNAPSHOT", error instanceof Error ? error.message : "Cost derivation failed."],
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

      const missingCostRecipes = menuEvaluation.recipes
        .filter((recipe) => recipe.status === "MISSING_COSTS")
        .map((recipe) => ({ recipe_id: recipe.recipe_id, missing: recipe.missing }));

      return {
        ...base,
        status: "READY_FOR_HUMAN_REVIEW",
        purchase: purchaseBase,
        menu: {
          normalized_input: menuInput,
          cost_snapshot: costSnapshot,
          evaluation: menuEvaluation,
          report: marginReport,
          verification: {
            valid: marginVerification.valid && costSnapshotMatches && purchaseVerification.valid,
            margin_report_valid: marginVerification.valid,
            purchase_receipt_valid: purchaseVerification.valid,
            source_cost_snapshot_matches: costSnapshotMatches,
            errors: [
              ...marginVerification.errors,
              ...(costSnapshotMatches ? [] : ["SOURCE_COST_SNAPSHOT_MISMATCH"])
            ]
          }
        },
        warnings: [
          ...(purchaseEvaluation.policy_status === "APPROVAL_REQUIRED" ? ["HUMAN_APPROVAL_REQUIRED"] : []),
          ...(missingCostRecipes.length ? ["MISSING_MENU_COSTS"] : [])
        ],
        missing_cost_recipes: missingCostRecipes,
        next_step: "Review the supplier source documents and the unapproved decision receipt. Missing menu costs require a separate verified source; this cycle did not authorize or place an order."
      };
    }
  );

  return [
    "evaluate_purchase_request",
    "create_purchase_receipt",
    "verify_purchase_receipt",
    "calculate_kitchen_demand",
    "create_kitchen_demand_report",
    "verify_kitchen_demand_report",
    "evaluate_kitchen_menu",
    "create_kitchen_margin_report",
    "verify_kitchen_margin_report",
    "calculate_kitchen_demand_from_csv",
    "evaluate_purchase_request_from_csv",
    "evaluate_kitchen_menu_from_csv",
    "run_kitchen_procurement_cycle_from_csv"
  ];
}
