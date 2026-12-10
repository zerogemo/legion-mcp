import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { pythonCanonicalJSON, verifyDocument } from "../scripts/verify_procurement_receipt.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "schemas", "examples", "procurement-batch.receipt.example.json");
const fixture = JSON.parse(await readFile(fixturePath, "utf8"));

test("Python-compatible canonical JSON escapes Unicode and sorts object keys", () => {
  assert.equal(pythonCanonicalJSON({ z: "é", a: "😀" }),
    '{"a":"\\ud83d\\ude00","z":"\\u00e9"}');
});

test("Node verifier accepts published three-line fixture", () => {
  const result = verifyDocument(structuredClone(fixture));
  assert.equal(result.valid, true);
  assert.equal(result.rows, 3);
  assert.deepEqual(result.statuses, ["compared", "invalid_request", "no_comparable_offers"]);
  assert.equal(result.sha256, "8efa77b9acecfe30d996e938f758a791113b853c11c7ab9d1f89cbb938a3b4a6");
});

test("Node verifier rejects a tampered row", () => {
  const changed = structuredClone(fixture);
  changed.receipt.rows[0].evidence.comparable[0].landed_total_minor += 1;
  assert.throws(() => verifyDocument(changed), /row 1 evidence SHA-256 mismatch/);
});

test("Node verifier rejects an altered envelope digest", () => {
  const changed = structuredClone(fixture);
  changed.sha256 = "0".repeat(64);
  assert.throws(() => verifyDocument(changed), /batch envelope SHA-256 mismatch/);
});
