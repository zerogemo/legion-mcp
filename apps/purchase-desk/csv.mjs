import { parseRows, csvCell } from "../shared/csv.mjs";
import { isCurrency, minorDecimal, parseMinor } from "../shared/money.mjs";

const REQUIRED = [
  "quote_id", "item_id", "supplier", "currency", "tax_basis",
  "pack_units", "pack_unit", "price_per_pack", "minimum_packs",
  "pack_increment", "available_packs", "shipping", "fees",
  "delivery_days", "valid_until"
];


function integerOrNull(value, rowNumber, column, allowBlank = false) {
  const clean = String(value ?? "").trim();
  if (clean === "" && allowBlank) return null;
  if (!/^(?:0|[1-9]\d*)$/.test(clean)) {
    throw new Error("Row " + rowNumber + ": " + column + " must be a non-negative whole number" + (allowBlank ? " or blank" : ""));
  }
  const result = Number(clean);
  if (!Number.isSafeInteger(result)) throw new Error("Row " + rowNumber + ": " + column + " exceeds the safe integer range");
  return result;
}

function positiveNumber(value, rowNumber, column) {
  const clean = String(value ?? "").trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(clean) || Number(clean) <= 0 || !Number.isFinite(Number(clean))) {
    throw new Error("Row " + rowNumber + ": " + column + " must be a positive number");
  }
  return Number(clean);
}

export function parseQuoteCsv(source, existingItems, requestDefaults = {}) {
  const rows = parseRows(source);
  if (rows.length < 2) throw new Error("CSV needs a header row and at least one quote row");
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  if (new Set(header).size !== header.length) throw new Error("CSV contains duplicate column names");
  const missing = REQUIRED.filter((column) => !header.includes(column));
  if (missing.length) throw new Error("CSV is missing required columns: " + missing.join(", "));

  const index = new Map(header.map((name, i) => [name, i]));
  const itemIndex = new Map(existingItems.map((item) => [item.id, item]));
  const get = (record, name) => record[index.get(name)] ?? "";
  const quotes = [];
  const problems = [];

  rows.slice(1).forEach((record, offset) => {
    const rowNumber = offset + 2;
    if (record.length > header.length) {
      problems.push("Row " + rowNumber + ": has more fields than the header");
      return;
    }
    const value = (name) => get(record, name).trim();
    try {
      const itemId = value("item_id");
      const item = itemIndex.get(itemId);
      if (!item) throw new Error("unknown item_id " + itemId);
      const packUnit = value("pack_unit");
      if (packUnit.toLocaleLowerCase("en") !== String(item.unit).trim().toLocaleLowerCase("en")) {
        throw new Error("pack_unit must match item unit " + item.unit);
      }
      const currency = value("currency") || requestDefaults.currency || "EUR";
      const taxBasis = value("tax_basis") || requestDefaults.tax_basis || "ex_vat";
      if (!isCurrency(currency)) throw new Error("currency must be a supported ISO 4217 code");
      if (!["ex_vat", "inc_vat", "no_tax"].includes(taxBasis)) throw new Error("invalid tax_basis");
      const quote = {
        id: value("quote_id"),
        item_id: itemId,
        supplier: value("supplier"),
        currency,
        tax_basis: taxBasis,
        pack_units: positiveNumber(value("pack_units"), rowNumber, "pack_units"),
        pack_unit: packUnit,
        price_per_pack_minor: parseMinor(value("price_per_pack"), currency, "price_per_pack"),
        minimum_packs: integerOrNull(value("minimum_packs"), rowNumber, "minimum_packs"),
        pack_increment: integerOrNull(value("pack_increment"), rowNumber, "pack_increment"),
        available_packs: integerOrNull(value("available_packs"), rowNumber, "available_packs", true),
        shipping_minor: parseMinor(value("shipping"), currency, "shipping", { nullable: true }),
        fees_minor: parseMinor(value("fees"), currency, "fees", { nullable: true }),
        delivery_days: integerOrNull(value("delivery_days"), rowNumber, "delivery_days", true),
        valid_until: value("valid_until") || null
      };
      if (header.includes("source_reference")) quote.source_reference = get(record, "source_reference").trim();
      if (!quote.id) throw new Error("quote_id is required");
      if (!quote.supplier) throw new Error("supplier is required");
      quotes.push(quote);
    } catch (error) {
      problems.push("Row " + rowNumber + ": " + error.message);
    }
  });

  if (problems.length) {
    const shown = problems.slice(0, 10);
    const rest = problems.length - shown.length;
    throw new Error("CSV import rejected:\n" + shown.join("\n") + (rest ? "\n… and " + rest + " more row errors" : ""));
  }
  if (!quotes.length) throw new Error("CSV has no valid quote rows");
  return quotes;
}


export function exportQuoteCsv(quotes) {
  const columns = [...REQUIRED, "source_reference"];
  const lines = [columns.join(",")];
  for (const quote of quotes) {
    const values = {
      quote_id: quote.id,
      item_id: quote.item_id,
      supplier: quote.supplier,
      currency: quote.currency,
      tax_basis: quote.tax_basis,
      pack_units: quote.pack_units,
      pack_unit: quote.pack_unit,
      price_per_pack: minorDecimal(quote.price_per_pack_minor, quote.currency),
      minimum_packs: quote.minimum_packs,
      pack_increment: quote.pack_increment,
      available_packs: quote.available_packs,
      shipping: minorDecimal(quote.shipping_minor, quote.currency),
      fees: minorDecimal(quote.fees_minor, quote.currency),
      delivery_days: quote.delivery_days,
      valid_until: quote.valid_until,
      source_reference: quote.source_reference || ""
    };
    lines.push(columns.map((column) => csvCell(values[column])).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export const QUOTE_CSV_COLUMNS = REQUIRED;
