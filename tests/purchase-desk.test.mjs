import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateDecision, createReceipt, verifyReceipt, canonicalJson, validateInput
} from "../apps/purchase-desk/engine.mjs";
import { readFile } from "node:fs/promises";

const sample = JSON.parse(await readFile(new URL("../apps/purchase-desk/sample-input.json", import.meta.url), "utf8"));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test("sample scenario recommends the actual landed-cost winner and triggers review threshold", () => {
  const result = evaluateDecision(sample);
  assert.equal(result.contract, "legion-purchase-decision/1");
  assert.equal(result.currency, "EUR");
  assert.equal(result.grand_total_minor, 15450);
  assert.equal(result.policy_status, "APPROVAL_REQUIRED");
  assert.equal(result.lines.find((line) => line.item_id === "TOM-10").selected.supplier, "KitchenSupply");
  assert.equal(result.lines.find((line) => line.item_id === "TOM-10").selected.packs_ordered, 2);
});

test("unknown shipping is excluded instead of treated as zero", () => {
  const result = evaluateDecision(sample);
  const tomato = result.lines.find((line) => line.item_id === "TOM-10");
  assert.ok(tomato.excluded.some((entry) => entry.quote_id === "TOM-C" && entry.reason === "UNKNOWN_SHIPPING_COST"));
});

test("minimum packs and pack increments are normalized before ranking", () => {
  const input = clone(sample);
  input.items = [{ id: "A", description: "Test ingredient", quantity: 11, unit: "kg" }];
  input.request.min_comparable_quotes = 1;
  input.request.approval_threshold_minor = null;
  input.request.budget_minor = null;
  input.quotes = [{
    id: "Q1", item_id: "A", supplier: "FreshFoods", currency: "EUR", tax_basis: "ex_vat",
    pack_units: 2, pack_unit: "kg", price_per_pack_minor: 100, minimum_packs: 3,
    pack_increment: 4, available_packs: 20, shipping_minor: 0, fees_minor: 0,
    delivery_days: 1, valid_until: "2026-12-30"
  }];
  const result = evaluateDecision(input);
  assert.equal(result.lines[0].selected.packs_ordered, 8);
  assert.equal(result.lines[0].selected.units_delivered, 16);
});

test("hard budget ceiling blocks an otherwise complete decision", () => {
  const input = clone(sample);
  input.request.budget_minor = 15000;
  const result = evaluateDecision(input);
  assert.equal(result.policy_status, "BLOCKED");
  assert.ok(result.policy_reasons.includes("BUDGET_EXCEEDED"));
});

test("a quote from a supplier outside the allowlist cannot win", () => {
  const input = clone(sample);
  input.request.allowed_suppliers = ["FreshFoods"];
  const result = evaluateDecision(input);
  const tomato = result.lines.find((line) => line.item_id === "TOM-10");
  assert.equal(tomato.selected.supplier, "FreshFoods");
  assert.ok(tomato.excluded.some((entry) => entry.quote_id === "TOM-B" && entry.reason === "SUPPLIER_NOT_ALLOWLISTED"));
});

test("stock and expired quotes are excluded explicitly", () => {
  const input = clone(sample);
  input.quotes = [{
    ...input.quotes[0], available_packs: 1
  }, {
    ...input.quotes[1], valid_until: "2026-12-10"
  }];
  const result = evaluateDecision(input);
  assert.equal(result.lines[0].status, "NO_COMPARABLE_OFFERS");
  assert.deepEqual(new Set(result.lines[0].excluded.map((entry) => entry.reason)), new Set(["INSUFFICIENT_STOCK", "QUOTE_EXPIRED"]));
  assert.equal(result.policy_status, "BLOCKED");
});

test("duplicate quote IDs are excluded instead of producing an ambiguous winner", () => {
  const input = clone(sample);
  input.quotes.push({ ...input.quotes[0], item_id: "RICE-20" });
  const result = evaluateDecision(input);
  assert.ok(result.lines[0].excluded.some((entry) => entry.reason === "DUPLICATE_QUOTE_ID"));
  assert.ok(result.lines[1].excluded.some((entry) => entry.reason === "DUPLICATE_QUOTE_ID"));
});

test("pack-unit mismatch is excluded even when the numeric quantity looks comparable", () => {
  const input = clone(sample);
  input.quotes[0].pack_unit = "L";
  const result = evaluateDecision(input);
  const tomato = result.lines.find((line) => line.item_id === "TOM-10");
  assert.ok(tomato.excluded.some((entry) => entry.quote_id === "TOM-A" && entry.reason === "PACK_UNIT_MISMATCH"));
  assert.equal(tomato.selected.supplier, "KitchenSupply");
});

test("invalid currency or tax basis is not silently normalized", () => {
  const input = clone(sample);
  input.quotes[0].currency = "USD";
  input.quotes[1].tax_basis = "inc_vat";
  const result = evaluateDecision(input);
  const tomato = result.lines[0];
  assert.ok(tomato.excluded.some((entry) => entry.reason === "CURRENCY_MISMATCH"));
  assert.ok(tomato.excluded.some((entry) => entry.reason === "TAX_BASIS_MISMATCH"));
  assert.equal(tomato.status, "NO_COMPARABLE_OFFERS");
});

test("receipt verifies, then detects tampering and recalculation mismatch", async () => {
  const receipt = await createReceipt(sample, { created_at: "2026-12-11T00:00:00.000Z" });
  const verified = await verifyReceipt(receipt);
  assert.equal(verified.valid, true);
  assert.equal(verified.integrity_valid, true);
  assert.equal(verified.recalculation_matches, true);

  const changed = clone(receipt);
  changed.evaluation.grand_total_minor += 1;
  const tampered = await verifyReceipt(changed);
  assert.equal(tampered.valid, false);
  assert.equal(tampered.integrity_valid, false);
  assert.equal(tampered.recalculation_matches, false);

  const forged = clone(receipt);
  forged.evaluation.grand_total_minor += 1;
  const { digest: ignored, ...payload } = forged;
  const { sha256Hex } = await import("../apps/purchase-desk/engine.mjs");
  forged.digest = await sha256Hex(payload);
  const recalculated = await verifyReceipt(forged);
  assert.equal(recalculated.integrity_valid, true);
  assert.equal(recalculated.recalculation_matches, false);
});

test("a blocked decision cannot be given an approval record", async () => {
  const input = clone(sample);
  input.request.budget_minor = 1;
  await assert.rejects(() => createReceipt(input, {
    approval: { approved_by: "Operator", approved_at: "2026-12-11T00:00:00.000Z" }
  }), /blocked decision cannot be approved/i);
});

test("unsupported ISO currency codes are rejected", () => {
  const input = clone(sample);
  input.request.currency = "ZZZ";
  assert.throws(() => validateInput(input), /supported ISO 4217 code/);
});

test("a valid operator approval is preserved in the verified receipt", async () => {
  const receipt = await createReceipt(sample, {
    created_at: "2026-12-11T00:00:00.000Z",
    approval: { approved_by: "Operations lead", approved_at: "2026-12-11T00:05:00.000Z" }
  });
  const verified = await verifyReceipt(receipt);
  assert.equal(verified.valid, true);
  assert.equal(receipt.approval.approved_by, "Operations lead");
});

test("canonical JSON sorts object keys but preserves array order", () => {
  assert.equal(canonicalJson({ b: 2, a: 1, z: [3, 2] }), '{"a":1,"b":2,"z":[3,2]}');
});
