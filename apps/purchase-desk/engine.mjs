import { isCurrency } from "../shared/money.mjs";
const CONTRACT = "legion-purchase-decision/1";
const INPUT_CONTRACT = "legion-purchase-desk-input/1";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isSafeInt(value, min = 0) {
  return Number.isSafeInteger(value) && value >= min;
}
function normalizedText(value) {
  return String(value ?? "").trim().toLocaleLowerCase("en");
}
function addSafe(a, b) {
  const result = a + b;
  assert(Number.isSafeInteger(result), "Money total exceeds the safe integer range");
  return result;
}
function multiplySafe(a, b) {
  const result = a * b;
  assert(Number.isSafeInteger(result), "Money total exceeds the safe integer range");
  return result;
}

export function validateInput(input) {
  assert(isObject(input), "Input must be a JSON object");
  assert(input.contract === INPUT_CONTRACT, "Unsupported input contract");
  assert(typeof input.as_of === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.as_of), "as_of must be YYYY-MM-DD");
  const parsedDate = new Date(input.as_of + "T00:00:00Z");
  assert(!Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === input.as_of, "as_of is not a real calendar date");
  assert(isObject(input.request), "request must be an object");
  const request = input.request;
  assert(typeof request.id === "string" && request.id.trim(), "request.id is required");
  assert(isCurrency(request.currency), "request.currency must be a supported ISO 4217 code");
  assert(["ex_vat", "inc_vat", "no_tax"].includes(request.tax_basis), "request.tax_basis must be ex_vat, inc_vat or no_tax");
  assert(request.budget_minor === null || isSafeInt(request.budget_minor), "budget_minor must be a non-negative integer or null");
  assert(request.approval_threshold_minor === null || isSafeInt(request.approval_threshold_minor), "approval_threshold_minor must be a non-negative integer or null");
  assert(isSafeInt(request.min_comparable_quotes, 1) && request.min_comparable_quotes <= 15, "min_comparable_quotes must be between 1 and 15");
  assert(request.max_delivery_days === null || isSafeInt(request.max_delivery_days), "max_delivery_days must be a non-negative integer or null");
  assert(Array.isArray(request.allowed_suppliers), "allowed_suppliers must be an array");
  assert(Array.isArray(input.items) && input.items.length > 0 && input.items.length <= 100, "items must contain 1 to 100 rows");
  assert(Array.isArray(input.quotes), "quotes must be an array");

  const itemIds = new Set();
  for (const [index, item] of input.items.entries()) {
    assert(isObject(item), "item " + index + " must be an object");
    assert(typeof item.id === "string" && item.id.trim(), "item " + index + " needs an id");
    assert(!itemIds.has(item.id), "duplicate item id: " + item.id);
    itemIds.add(item.id);
    assert(typeof item.description === "string" && item.description.trim(), "item " + item.id + " needs a description");
    assert(typeof item.unit === "string" && item.unit.trim(), "item " + item.id + " needs a unit");
    assert(typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity > 0, "item " + item.id + " quantity must be greater than zero");
  }

  const perItem = new Map();
  for (const [index, quote] of input.quotes.entries()) {
    assert(isObject(quote), "quote " + index + " must be an object");
    assert(typeof quote.id === "string" && quote.id.trim(), "quote " + index + " needs an id");
    assert(typeof quote.item_id === "string" && itemIds.has(quote.item_id), "quote " + quote.id + " refers to an unknown item_id");
    assert(typeof quote.supplier === "string" && quote.supplier.trim(), "quote " + quote.id + " needs a supplier");
    assert(isCurrency(quote.currency), "quote " + quote.id + " currency must be a supported ISO 4217 code");
    assert(["ex_vat", "inc_vat", "no_tax"].includes(quote.tax_basis), "quote " + quote.id + " has an invalid tax_basis");
    assert(typeof quote.pack_unit === "string" && quote.pack_unit.trim(), "quote " + quote.id + " needs pack_unit");
    assert(typeof quote.price_per_pack_minor === "number" && isSafeInt(quote.price_per_pack_minor), "quote " + quote.id + " price_per_pack_minor must be a non-negative integer");
    assert(typeof quote.pack_units === "number" && Number.isFinite(quote.pack_units) && quote.pack_units > 0, "quote " + quote.id + " pack_units must be greater than zero");
    assert(isSafeInt(quote.minimum_packs, 1), "quote " + quote.id + " minimum_packs must be at least one");
    assert(isSafeInt(quote.pack_increment, 1), "quote " + quote.id + " pack_increment must be at least one");
    assert(quote.available_packs === null || isSafeInt(quote.available_packs), "quote " + quote.id + " available_packs must be a non-negative integer or null");
    assert(quote.shipping_minor === null || isSafeInt(quote.shipping_minor), "quote " + quote.id + " shipping_minor must be a non-negative integer or null");
    assert(quote.fees_minor === null || isSafeInt(quote.fees_minor), "quote " + quote.id + " fees_minor must be a non-negative integer or null");
    assert(quote.delivery_days === null || isSafeInt(quote.delivery_days), "quote " + quote.id + " delivery_days must be a non-negative integer or null");
    assert(quote.valid_until === null || (typeof quote.valid_until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(quote.valid_until) && !Number.isNaN(Date.parse(quote.valid_until + "T00:00:00Z")) && new Date(quote.valid_until + "T00:00:00Z").toISOString().slice(0, 10) === quote.valid_until), "quote " + quote.id + " valid_until must be a real YYYY-MM-DD date or null");
    assert(quote.source_reference === undefined || quote.source_reference === null || typeof quote.source_reference === "string", "quote " + quote.id + " source_reference must be text");
    perItem.set(quote.item_id, (perItem.get(quote.item_id) || 0) + 1);
    assert(perItem.get(quote.item_id) <= 15, "item " + quote.item_id + " exceeds 15 supplier quotes");
  }
  return true;
}

function exclusionReason(quote, input, duplicateIds) {
  const request = input.request;
  const item = input.items.find((candidate) => candidate.id === quote.item_id);
  if (duplicateIds.has(quote.id)) return "DUPLICATE_QUOTE_ID";
  if (normalizedText(quote.currency) !== normalizedText(request.currency)) return "CURRENCY_MISMATCH";
  if (quote.tax_basis !== request.tax_basis) return "TAX_BASIS_MISMATCH";
  if (!item || normalizedText(quote.pack_unit) !== normalizedText(item.unit)) return "PACK_UNIT_MISMATCH";
  if (request.allowed_suppliers.length > 0 && !request.allowed_suppliers.some((name) => normalizedText(name) === normalizedText(quote.supplier))) return "SUPPLIER_NOT_ALLOWLISTED";
  if (quote.valid_until !== null && quote.valid_until < input.as_of) return "QUOTE_EXPIRED";
  if (quote.shipping_minor === null) return "UNKNOWN_SHIPPING_COST";
  if (quote.fees_minor === null) return "UNKNOWN_ADDITIONAL_FEES";
  if (quote.available_packs === null) return "UNKNOWN_STOCK";
  if (request.max_delivery_days !== null && quote.delivery_days === null) return "UNKNOWN_DELIVERY_TIME";
  if (request.max_delivery_days !== null && quote.delivery_days > request.max_delivery_days) return "DELIVERY_TOO_SLOW";
  return null;
}

export function evaluateDecision(input) {
  validateInput(input);
  const duplicateCounts = new Map();
  for (const quote of input.quotes) duplicateCounts.set(quote.id, (duplicateCounts.get(quote.id) || 0) + 1);
  const duplicateIds = new Set([...duplicateCounts].filter(([, count]) => count > 1).map(([id]) => id));
  const lines = [];
  let grandTotal = 0;

  for (const item of input.items) {
    const sourceQuotes = input.quotes.filter((quote) => quote.item_id === item.id);
    const comparable = [];
    const excluded = [];

    for (const quote of sourceQuotes) {
      const reason = exclusionReason(quote, input, duplicateIds);
      if (reason) {
        excluded.push({ quote_id: quote.id, supplier: quote.supplier, source_reference: quote.source_reference || null, reason });
        continue;
      }
      if (!Number.isSafeInteger(quote.pack_units * 1_000_000)) {
        excluded.push({ quote_id: quote.id, supplier: quote.supplier, reason: "PACK_SIZE_PRECISION_UNSUPPORTED" });
        continue;
      }
      const rawPacksNeeded = Math.ceil(item.quantity / quote.pack_units);
      const steppedPacks = Math.ceil(rawPacksNeeded / quote.pack_increment) * quote.pack_increment;
      const packsOrdered = Math.max(quote.minimum_packs, steppedPacks);
      if (!Number.isSafeInteger(packsOrdered) || packsOrdered > quote.available_packs) {
        excluded.push({ quote_id: quote.id, supplier: quote.supplier, reason: "INSUFFICIENT_STOCK" });
        continue;
      }
      let goodsTotal;
      let landedTotal;
      try {
        goodsTotal = multiplySafe(packsOrdered, quote.price_per_pack_minor);
        landedTotal = addSafe(addSafe(goodsTotal, quote.shipping_minor), quote.fees_minor);
      } catch {
        excluded.push({ quote_id: quote.id, supplier: quote.supplier, reason: "TOTAL_OUT_OF_RANGE" });
        continue;
      }
      comparable.push({
        quote_id: quote.id,
        supplier: quote.supplier,
        source_reference: quote.source_reference || null,
        packs_ordered: packsOrdered,
        pack_units: quote.pack_units,
        pack_unit: quote.pack_unit,
        units_delivered: packsOrdered * quote.pack_units,
        goods_total_minor: goodsTotal,
        shipping_minor: quote.shipping_minor,
        fees_minor: quote.fees_minor,
        landed_total_minor: landedTotal,
        delivery_days: quote.delivery_days,
        valid_until: quote.valid_until
      });
    }

    comparable.sort((a, b) =>
      a.landed_total_minor - b.landed_total_minor ||
      (a.delivery_days ?? Number.MAX_SAFE_INTEGER) - (b.delivery_days ?? Number.MAX_SAFE_INTEGER) ||
      normalizedText(a.supplier).localeCompare(normalizedText(b.supplier)) ||
      a.quote_id.localeCompare(b.quote_id)
    );

    const selected = comparable[0] || null;
    const lineStatus = !selected ? "NO_COMPARABLE_OFFERS" :
      comparable.length < input.request.min_comparable_quotes ? "REVIEW_TOO_FEW_QUOTES" : "COMPARED";
    if (selected) grandTotal = addSafe(grandTotal, selected.landed_total_minor);
    lines.push({
      item_id: item.id,
      description: item.description,
      requested_quantity: item.quantity,
      unit: item.unit,
      status: lineStatus,
      comparable_offer_count: comparable.length,
      selected,
      alternatives: comparable.slice(1),
      excluded
    });
  }

  const incompleteLines = lines.filter((line) => !line.selected);
  const reviewLines = lines.filter((line) => line.status === "REVIEW_TOO_FEW_QUOTES");
  let policyStatus = "PASS";
  const policyReasons = [];
  if (incompleteLines.length) {
    policyStatus = "BLOCKED";
    policyReasons.push("ONE_OR_MORE_ITEMS_HAVE_NO_COMPARABLE_OFFER");
  }
  if (input.request.budget_minor !== null && grandTotal > input.request.budget_minor) {
    policyStatus = "BLOCKED";
    policyReasons.push("BUDGET_EXCEEDED");
  }
  if (policyStatus !== "BLOCKED") {
    if (reviewLines.length) policyReasons.push("INSUFFICIENT_COMPETITIVE_QUOTES");
    if (input.request.approval_threshold_minor !== null && grandTotal > input.request.approval_threshold_minor) policyReasons.push("HUMAN_APPROVAL_THRESHOLD_EXCEEDED");
    if (policyReasons.length) policyStatus = "APPROVAL_REQUIRED";
  }

  return {
    contract: CONTRACT,
    request_id: input.request.id,
    as_of: input.as_of,
    currency: input.request.currency,
    tax_basis: input.request.tax_basis,
    line_count: lines.length,
    complete_line_count: lines.length - incompleteLines.length,
    grand_total_minor: grandTotal,
    budget_minor: input.request.budget_minor,
    budget_remaining_minor: input.request.budget_minor === null ? null : input.request.budget_minor - grandTotal,
    policy_status: policyStatus,
    policy_reasons: policyReasons,
    lines
  };
}

export function canonicalJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Non-finite numbers are not canonical JSON");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (isObject(value)) {
    const keys = Object.keys(value).sort();
    return "{" + keys.map((key) => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
  }
  throw new Error("Unsupported value in canonical JSON");
}

export async function sha256Hex(value) {
  const subtle = globalThis.crypto?.subtle;
  assert(subtle, "Web Crypto is required for SHA-256 receipts; serve this app on localhost or HTTPS");
  const bytes = new TextEncoder().encode(typeof value === "string" ? value : canonicalJson(value));
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function createReceipt(input, options = {}) {
  input = structuredClone(input);
  const evaluation = evaluateDecision(input);
  const approval = options.approval ?? null;
  if (approval !== null) {
    assert(evaluation.policy_status !== "BLOCKED", "A blocked decision cannot be approved");
    assert(isObject(approval) && typeof approval.approved_by === "string" && approval.approved_by.trim(), "approval.approved_by is required");
    assert(typeof approval.approved_at === "string" && !Number.isNaN(Date.parse(approval.approved_at)), "approval.approved_at must be an ISO timestamp");
  }
  const payload = {
    contract: CONTRACT,
    created_at: options.created_at || new Date().toISOString(),
    input,
    evaluation,
    approval
  };
  return { ...payload, digest: await sha256Hex(payload) };
}

export async function verifyReceipt(receipt) {
  const errors = [];
  if (!isObject(receipt) || receipt.contract !== CONTRACT) {
    return { valid: false, integrity_valid: false, recalculation_matches: false, errors: ["UNSUPPORTED_RECEIPT_CONTRACT"] };
  }
  const { digest, ...payload } = receipt;
  let integrityValid = false;
  try {
    integrityValid = typeof digest === "string" && /^[a-f0-9]{64}$/.test(digest) && (await sha256Hex(payload)) === digest;
  } catch (error) {
    errors.push("DIGEST_CHECK_ERROR: " + error.message);
  }
  if (!integrityValid) errors.push("DIGEST_MISMATCH");
  let recalculationMatches = false;
  try {
    const recalculated = evaluateDecision(receipt.input);
    recalculationMatches = canonicalJson(recalculated) === canonicalJson(receipt.evaluation);
  } catch (error) {
    errors.push("RECALCULATION_ERROR: " + error.message);
  }
  if (!recalculationMatches) errors.push("RECALCULATION_MISMATCH");
  if (receipt.approval !== null && receipt.approval !== undefined) {
    if (receipt.evaluation?.policy_status === "BLOCKED") errors.push("BLOCKED_DECISION_HAS_APPROVAL");
    if (!isObject(receipt.approval) || typeof receipt.approval.approved_by !== "string" || !receipt.approval.approved_by.trim()) errors.push("INVALID_APPROVAL_RECORD");
  }
  return {
    valid: integrityValid && recalculationMatches && errors.length === 0,
    integrity_valid: integrityValid,
    recalculation_matches: recalculationMatches,
    errors
  };
}

export const PURCHASE_DESK_CONTRACT = CONTRACT;
export const PURCHASE_DESK_INPUT_CONTRACT = INPUT_CONTRACT;
