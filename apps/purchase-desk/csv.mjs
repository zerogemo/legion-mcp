const REQUIRED = [
  "quote_id", "item_id", "supplier", "currency", "tax_basis",
  "pack_units", "pack_unit", "price_per_pack", "minimum_packs",
  "pack_increment", "available_packs", "shipping", "fees",
  "delivery_days", "valid_until"
];

function parseRows(source) {
  if (typeof source !== "string") throw new Error("CSV content must be text");
  const text = source.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      if (field.length !== 0) throw new Error("Unexpected quote in CSV at character " + (i + 1));
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  if (inQuotes) throw new Error("CSV contains an unterminated quoted field");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function amountToMinor(value, rowNumber, column, allowBlank = false) {
  const clean = String(value ?? "").trim();
  if (clean === "" && allowBlank) return null;
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(clean)) {
    throw new Error("Row " + rowNumber + ": " + column + " must be a non-negative amount with up to 2 decimals");
  }
  const [whole, fraction = ""] = clean.split(".");
  const result = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(result)) throw new Error("Row " + rowNumber + ": " + column + " exceeds the safe money range");
  return result;
}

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
      if (!["EUR", "GBP", "USD"].includes(currency)) throw new Error("currency must be EUR, GBP or USD");
      if (!["ex_vat", "inc_vat", "no_tax"].includes(taxBasis)) throw new Error("invalid tax_basis");
      const quote = {
        id: value("quote_id"),
        item_id: itemId,
        supplier: value("supplier"),
        currency,
        tax_basis: taxBasis,
        pack_units: positiveNumber(value("pack_units"), rowNumber, "pack_units"),
        pack_unit: packUnit,
        price_per_pack_minor: amountToMinor(value("price_per_pack"), rowNumber, "price_per_pack"),
        minimum_packs: integerOrNull(value("minimum_packs"), rowNumber, "minimum_packs"),
        pack_increment: integerOrNull(value("pack_increment"), rowNumber, "pack_increment"),
        available_packs: integerOrNull(value("available_packs"), rowNumber, "available_packs", true),
        shipping_minor: amountToMinor(value("shipping"), rowNumber, "shipping", true),
        fees_minor: amountToMinor(value("fees"), rowNumber, "fees", true),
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

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function minorToAmount(value) {
  if (value === null || value === undefined || value === "") return "";
  return (value / 100).toFixed(2);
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
      price_per_pack: minorToAmount(quote.price_per_pack_minor),
      minimum_packs: quote.minimum_packs,
      pack_increment: quote.pack_increment,
      available_packs: quote.available_packs,
      shipping: minorToAmount(quote.shipping_minor),
      fees: minorToAmount(quote.fees_minor),
      delivery_days: quote.delivery_days,
      valid_until: quote.valid_until,
      source_reference: quote.source_reference || ""
    };
    lines.push(columns.map((column) => csvCell(values[column])).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export const QUOTE_CSV_COLUMNS = REQUIRED;
