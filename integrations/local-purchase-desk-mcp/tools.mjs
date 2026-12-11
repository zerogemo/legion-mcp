import * as z from "zod/v4";

import {
  createReceipt,
  evaluateDecision,
  verifyReceipt
} from "../../apps/purchase-desk/engine.mjs";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nullableMinor = z.number().int().min(0).nullable();
const nullableDays = z.number().int().min(0).nullable();

export const purchaseDeskInputSchema = z.object({
  contract: z.literal("legion-purchase-desk-input/1"),
  as_of: DATE,
  request: z.object({
    id: z.string().trim().min(1).max(120),
    currency: z.enum(["EUR", "GBP", "USD"]),
    tax_basis: z.enum(["ex_vat", "inc_vat", "no_tax"]),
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
    currency: z.enum(["EUR", "GBP", "USD"]),
    tax_basis: z.enum(["ex_vat", "inc_vat", "no_tax"]),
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

const receiptSchema = z.record(z.string(), z.unknown());
const outputSchema = z.record(z.string(), z.unknown());

const timestampWithZone = z.string().refine((value) => {
  const hasZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
  return hasZone && Number.isFinite(Date.parse(value));
}, "created_at must be a valid ISO 8601 timestamp with a timezone");

function toolError(error) {
  const message = error instanceof Error ? error.message : "The local Purchase Desk operation failed.";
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
 * Register the three private, local-only Purchase Desk MCP tools.
 * The server object is supplied by the official MCP TypeScript SDK.
 */
export function registerPurchaseDeskTools(server) {
  register(
    server,
    "evaluate_purchase_request",
    "Evaluate a private purchase request",
    "Run the local LEGION Purchase Desk engine against a complete legion-purchase-desk-input/1 request. Returns a deterministic recommendation, comparable quotes, explicit exclusions and policy status. Unknown shipping, fees or stock are excluded rather than treated as zero. This runs locally; it does not transmit quote data, contact suppliers, approve an order or execute a purchase.",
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
    "Verify the receipt digest and independently recalculate the embedded Purchase Desk evaluation. Reports integrity and recalculation separately. A valid hash does not authenticate a supplier, the source quote, the operator or the approval authority.",
    z.object({
      receipt: receiptSchema.describe("A complete legion-purchase-decision/1 receipt.")
    }).strict(),
    async ({ receipt }) => verifyReceipt(receipt)
  );

  return [
    "evaluate_purchase_request",
    "create_purchase_receipt",
    "verify_purchase_receipt"
  ];
}
