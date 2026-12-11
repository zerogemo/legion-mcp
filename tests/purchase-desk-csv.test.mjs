import test from "node:test";
import assert from "node:assert/strict";
import { parseQuoteCsv, exportQuoteCsv } from "../apps/purchase-desk/csv.mjs";
import { evaluateDecision } from "../apps/purchase-desk/engine.mjs";

const items = [
  { id: "TOM-10", description: "Tomatoes", quantity: 10, unit: "kg" },
  { id: "RICE-20", description: "Rice", quantity: 20, unit: "kg" }
];
const header = "quote_id,item_id,supplier,currency,tax_basis,pack_units,pack_unit,price_per_pack,minimum_packs,pack_increment,available_packs,shipping,fees,delivery_days,valid_until";
const valid = header + "\r\nQ1,TOM-10,FreshFoods,EUR,ex_vat,2,kg,14.25,1,1,20,6.00,0.00,3,2026-12-20\r\n";

test("imports a supplier quote CSV with exact minor-unit conversion", () => {
  const result = parseQuoteCsv(valid, items, {currency:"EUR",tax_basis:"ex_vat"});
  assert.equal(result.length, 1);
  assert.equal(result[0].price_per_pack_minor, 1425);
  assert.equal(result[0].shipping_minor, 600);
  assert.equal(result[0].fees_minor, 0);
});

test("supports quoted commas and escaped quotes", () => {
  const source = header + ",source_reference\nQ2,TOM-10,\"Kitchen, \"\"Best\"\"\",EUR,ex_vat,2,kg,14.00,1,1,20,0,0,2,2026-12-20,\"mail, revised\"\n";
  const result = parseQuoteCsv(source, items);
  assert.equal(result[0].supplier, 'Kitchen, "Best"');
  assert.equal(result[0].source_reference, "mail, revised");
});

test("unknown shipping and fees remain null rather than silently becoming zero", () => {
  const source = header + "\nQ3,TOM-10,FreshFoods,EUR,ex_vat,2,kg,14,1,1,,,\n";
  const result = parseQuoteCsv(source, items);
  assert.equal(result[0].available_packs, null);
  assert.equal(result[0].shipping_minor, null);
  assert.equal(result[0].fees_minor, null);
  assert.equal(result[0].delivery_days, null);
});

test("rejects mismatched item units, unknown item IDs and malformed money", () => {
  const wrongUnit = header + "\nQ4,TOM-10,FreshFoods,EUR,ex_vat,2,L,14,1,1,20,0,0,1,\n";
  assert.throws(() => parseQuoteCsv(wrongUnit, items), /pack_unit must match item unit/);
  const unknown = header + "\nQ5,MISSING,FreshFoods,EUR,ex_vat,2,kg,14,1,1,20,0,0,1,\n";
  assert.throws(() => parseQuoteCsv(unknown, items), /unknown item_id/);
  const precision = header + "\nQ6,TOM-10,FreshFoods,EUR,ex_vat,2,kg,14.123,1,1,20,0,0,1,\n";
  assert.throws(() => parseQuoteCsv(precision, items), /up to 2 decimals/);
});

test("rejects duplicate headers and unterminated quoted fields", () => {
  assert.throws(() => parseQuoteCsv(header + ",quote_id\n" + valid.split("\r\n")[1] + "\n", items), /duplicate column/);
  assert.throws(() => parseQuoteCsv(header + "\nQ7,TOM-10,\"unfinished", items), /unterminated quoted field/);
});

test("decision results preserve source evidence references", () => {
  const quote = parseQuoteCsv(
    header + ",source_reference\nQ9,TOM-10,FreshFoods,EUR,ex_vat,2,kg,14.00,1,1,20,0,0,2,2026-12-20,local-file:quote-2026.pdf\n",
    items
  )[0];
  const input = {
    contract:"legion-purchase-desk-input/1",
    as_of:"2026-12-11",
    request:{
      id:"REQ-TRACE",currency:"EUR",tax_basis:"ex_vat",
      budget_minor:null,approval_threshold_minor:null,min_comparable_quotes:1,
      max_delivery_days:null,allowed_suppliers:[]
    },
    items:[items[0]],
    quotes:[quote]
  };
  const result = evaluateDecision(input);
  assert.equal(result.lines[0].selected.source_reference, "local-file:quote-2026.pdf");
});

test("CSV export can be re-imported without losing money values or references", () => {
  const original = parseQuoteCsv(
    header + ",source_reference\nQ8,TOM-10,\"Kitchen, Supply\",EUR,ex_vat,2,kg,14.37,1,1,30,3.50,0.25,2,2026-12-20,\"email: quote, final\"\n",
    items
  );
  const csv = exportQuoteCsv(original);
  const roundTrip = parseQuoteCsv(csv, items);
  assert.deepEqual(roundTrip, original);
});
