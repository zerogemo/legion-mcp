#!/usr/bin/env node
/**
 * Verify a LEGION procurement receipt in Node.js using only built-in modules.
 *
 * Verifies the declared receipt structure and SHA-256 integrity. It does not
 * recalculate landed costs or authenticate the source of supplier quotations.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";

const CONTRACT = "legion-procurement-batch/1";
const METHOD = "legion.landed-quote.v1";
const HASH_RE = /^[a-f0-9]{64}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,48}$/;
const REQUEST_KEYS = [
  "item_id", "delivery_zone", "quantity", "currency", "tax_basis",
  "max_delivery_days", "decision_date", "quotes",
];
const QUOTE_KEYS = [
  "quote_id", "item_id", "delivery_zone", "currency", "tax_basis",
  "units_per_pack", "price_per_pack_minor", "shipping_minor",
  "other_fees_minor", "minimum_packs", "pack_increment",
  "available_packs", "delivery_days", "valid_through",
];
const EVIDENCE_KEYS = [
  "method", "input", "comparable", "excluded", "lowest_comparable_quote_ids",
];

function fail(message) {
  throw new Error(message);
}

/** Match Python json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=True)
 * for the JSON values used by this receipt contract. */
function quotePythonString(value) {
  let out = '"';
  for (const character of value) {
    const cp = character.codePointAt(0);
    switch (cp) {
      case 0x08: out += "\\b"; break;
      case 0x09: out += "\\t"; break;
      case 0x0a: out += "\\n"; break;
      case 0x0c: out += "\\f"; break;
      case 0x0d: out += "\\r"; break;
      case 0x22: out += '\\"'; break;
      case 0x5c: out += "\\\\"; break;
      default:
        if (cp < 0x20 || cp > 0x7e) {
          if (cp <= 0xffff) {
            out += `\\u${cp.toString(16).padStart(4, "0")}`;
          } else {
            const adjusted = cp - 0x10000;
            const high = 0xd800 + (adjusted >> 10);
            const low = 0xdc00 + (adjusted & 0x3ff);
            out += `\\u${high.toString(16)}\\u${low.toString(16)}`;
          }
        } else {
          out += character;
        }
    }
  }
  return out + '"';
}

function compareCodePoints(a, b) {
  const aa = Array.from(a, (c) => c.codePointAt(0));
  const bb = Array.from(b, (c) => c.codePointAt(0));
  const n = Math.min(aa.length, bb.length);
  for (let i = 0; i < n; i += 1) {
    if (aa[i] !== bb[i]) return aa[i] - bb[i];
  }
  return aa.length - bb.length;
}

export function pythonCanonicalJSON(value) {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return quotePythonString(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) fail("receipt numbers must be safe integers");
    return Object.is(value, -0) ? "0" : String(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(pythonCanonicalJSON).join(",") + "]";
  }
  if (typeof value === "object") {
    const keys = Object.keys(value).sort(compareCodePoints);
    return "{" + keys.map((key) =>
      quotePythonString(key) + ":" + pythonCanonicalJSON(value[key])
    ).join(",") + "}";
  }
  fail("unsupported value in canonical JSON");
}

export function digest(value) {
  return createHash("sha256").update(pythonCanonicalJSON(value), "ascii").digest("hex");
}

function exactKeys(value, expected, where) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    fail(where + " must be an object");
  }
  const actual = Object.keys(value).sort();
  const required = [...expected].sort();
  const missing = required.filter((key) => !actual.includes(key));
  const extra = actual.filter((key) => !required.includes(key));
  if (missing.length) fail(where + " is missing keys: " + missing.join(", "));
  if (extra.length) fail(where + " has unexpected keys: " + extra.join(", "));
  return value;
}

function integer(value, where, minimum, maximum) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    fail(where + " must be a safe integer in [" + minimum + ", " + maximum + "]");
  }
}

function identifier(value, where) {
  if (typeof value !== "string" || !ID_RE.test(value)) fail(where + " is not a valid identifier");
}

function date(value, where, nullable = false) {
  if (nullable && value === null) return;
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) {
    fail(where + " must be YYYY-MM-DD" + (nullable ? " or null" : ""));
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    fail(where + " is not a real calendar date");
  }
}

function verifyRequest(value, where) {
  const request = exactKeys(value, REQUEST_KEYS, where);
  identifier(request.item_id, where + ".item_id");
  identifier(request.delivery_zone, where + ".delivery_zone");
  integer(request.quantity, where + ".quantity", 1, 1000000);
  if (typeof request.currency !== "string" || !/^[A-Z]{3}$/.test(request.currency)) {
    fail(where + ".currency must be a three-letter uppercase code");
  }
  if (!["net", "gross"].includes(request.tax_basis)) fail(where + ".tax_basis must be net or gross");
  integer(request.max_delivery_days, where + ".max_delivery_days", 1, 1000000);
  date(request.decision_date, where + ".decision_date");
  if (!Array.isArray(request.quotes) || request.quotes.length < 1 || request.quotes.length > 15) {
    fail(where + ".quotes must contain 1 to 15 offers");
  }
  request.quotes.forEach((raw, index) => {
    const qwhere = where + ".quotes[" + index + "]";
    const quote = exactKeys(raw, QUOTE_KEYS, qwhere);
    for (const key of ["quote_id", "item_id", "delivery_zone"]) identifier(quote[key], qwhere + "." + key);
    if (typeof quote.currency !== "string" || !/^[A-Z]{3}$/.test(quote.currency)) {
      fail(qwhere + ".currency must be a three-letter uppercase code");
    }
    if (!["net", "gross"].includes(quote.tax_basis)) fail(qwhere + ".tax_basis must be net or gross");
    for (const key of ["units_per_pack", "minimum_packs", "pack_increment"]) {
      integer(quote[key], qwhere + "." + key, 1, 1000000);
    }
    integer(quote.price_per_pack_minor, qwhere + ".price_per_pack_minor", 0, 100000000);
    for (const key of ["shipping_minor", "other_fees_minor"]) {
      if (quote[key] !== null) integer(quote[key], qwhere + "." + key, 0, 100000000);
    }
    for (const key of ["available_packs", "delivery_days"]) {
      if (quote[key] !== null) integer(quote[key], qwhere + "." + key, 1, 1000000);
    }
    date(quote.valid_through, qwhere + ".valid_through", true);
  });
}

function verifyEvidence(value, where, compared) {
  const evidence = exactKeys(value, EVIDENCE_KEYS, where);
  if (evidence.method !== METHOD) fail(where + ".method is unsupported");
  verifyRequest(evidence.input, where + ".input");
  if (!Array.isArray(evidence.comparable) || !Array.isArray(evidence.excluded) ||
      !Array.isArray(evidence.lowest_comparable_quote_ids)) {
    fail(where + " comparable, excluded and lowest IDs must be arrays");
  }
  const comparableIds = new Set();
  evidence.comparable.forEach((raw, index) => {
    const item = exactKeys(raw, [
      "quote_id", "packs", "units", "extra_units", "goods_minor",
      "landed_total_minor", "delivery_days",
    ], where + ".comparable[" + index + "]");
    identifier(item.quote_id, where + ".comparable[" + index + "].quote_id");
    if (comparableIds.has(item.quote_id)) fail(where + ".comparable contains duplicate quote IDs");
    comparableIds.add(item.quote_id);
    for (const key of ["packs", "delivery_days"]) integer(item[key], where + "." + key, 1, 1000000);
    integer(item.units, where + ".units", 1, 1000000000000);
    integer(item.extra_units, where + ".extra_units", 0, 999999999999);
    for (const key of ["goods_minor", "landed_total_minor"]) {
      integer(item[key], where + "." + key, 0, 100000200000000);
    }
  });
  evidence.excluded.forEach((raw, index) => {
    const item = exactKeys(raw, ["quote_id", "reasons"], where + ".excluded[" + index + "]");
    identifier(item.quote_id, where + ".excluded[" + index + "].quote_id");
    if (!Array.isArray(item.reasons) || item.reasons.length === 0 ||
        item.reasons.some((reason) => typeof reason !== "string" || reason.length === 0)) {
      fail(where + ".excluded[" + index + "].reasons must be non-empty strings");
    }
  });
  const lowest = evidence.lowest_comparable_quote_ids;
  lowest.forEach((id) => identifier(id, where + ".lowest_comparable_quote_ids"));
  if (new Set(lowest).size !== lowest.length) fail(where + ".lowest_comparable_quote_ids contains duplicates");
  if (lowest.some((id) => !comparableIds.has(id))) fail(where + ".lowest_comparable_quote_ids references a non-comparable offer");
  if (compared && (evidence.comparable.length === 0 || lowest.length === 0)) {
    fail(where + " is marked compared but has no selected comparable offer");
  }
  if (!compared && (evidence.comparable.length !== 0 || lowest.length !== 0)) {
    fail(where + " is marked no_comparable_offers but selects an offer");
  }
}

export function verifyDocument(document) {
  const envelope = exactKeys(document, ["receipt", "sha256"], "envelope");
  const receipt = exactKeys(envelope.receipt, ["schema", "rows"], "receipt");
  if (receipt.schema !== CONTRACT) fail("unsupported contract: " + String(receipt.schema));
  if (!Array.isArray(receipt.rows) || receipt.rows.length < 1 || receipt.rows.length > 100) {
    fail("receipt.rows must contain 1 to 100 rows");
  }
  const statuses = [];
  receipt.rows.forEach((raw, index) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      fail("receipt.rows[" + index + "] must be an object");
    }
    const status = raw.status;
    integer(raw.line, "receipt.rows[" + index + "].line", 1, 100);
    if (status === "compared" || status === "no_comparable_offers") {
      const row = exactKeys(raw, ["line", "status", "evidence", "sha256"], "row " + raw.line);
      verifyEvidence(row.evidence, "row " + row.line + ".evidence", status === "compared");
      if (typeof row.sha256 !== "string" || !HASH_RE.test(row.sha256) || row.sha256 !== digest(row.evidence)) {
        fail("row " + row.line + " evidence SHA-256 mismatch");
      }
    } else if (status === "invalid_request") {
      const row = exactKeys(raw, ["line", "status", "issues"], "row " + raw.line);
      if (!Array.isArray(row.issues) || row.issues.length === 0) fail("row " + row.line + ".issues must be non-empty");
      row.issues.forEach((rawIssue, issueIndex) => {
        const issue = exactKeys(rawIssue, ["path", "kind"], "row " + row.line + ".issues[" + issueIndex + "]");
        if (!Array.isArray(issue.path) || issue.path.some((part) =>
          !(typeof part === "string" || (Number.isSafeInteger(part) && part >= 0))
        )) fail("row " + row.line + ".issues[" + issueIndex + "].path is invalid");
        if (typeof issue.kind !== "string" || issue.kind.length === 0) {
          fail("row " + row.line + ".issues[" + issueIndex + "].kind must be non-empty");
        }
      });
    } else if (status === "duplicate_quote_id") {
      exactKeys(raw, ["line", "status"], "row " + raw.line);
    } else {
      fail("row " + raw.line + " has unknown status " + String(status));
    }
    statuses.push(status);
  });
  if (typeof envelope.sha256 !== "string" || !HASH_RE.test(envelope.sha256) ||
      envelope.sha256 !== digest(receipt)) {
    fail("batch envelope SHA-256 mismatch");
  }
  return {
    valid: true,
    contract: CONTRACT,
    rows: receipt.rows.length,
    statuses,
    sha256: envelope.sha256,
    integrity: "verified",
    recalculation: "not_performed",
    supplier_authentication: "not_provided",
  };
}

async function main() {
  const filename = process.argv[2];
  if (!filename) {
    console.error("Usage: node scripts/verify_procurement_receipt.mjs path/to/receipt.json");
    process.exitCode = 2;
    return;
  }
  try {
    const text = await readFile(filename, "utf8");
    const document = JSON.parse(text);
    console.log(JSON.stringify(verifyDocument(document)));
  } catch (error) {
    console.log(JSON.stringify({ valid: false, error: error.message }));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
