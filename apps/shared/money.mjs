import { currencyDigits } from "./currencies.mjs";

export const currencies = Object.freeze(Object.keys(currencyDigits));

export function isCurrency(code) {
  return typeof code === "string" && Object.hasOwn(currencyDigits, code);
}

export function minorDigits(code) {
  if (!isCurrency(code)) throw new Error("Unsupported ISO 4217 currency: " + code);
  return currencyDigits[code];
}

export function parseMinor(text, code, label = "Amount", { nullable = false, positive = false } = {}) {
  const digits = minorDigits(code);
  const clean = String(text ?? "").trim();
  if (nullable && clean === "") return null;
  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/.exec(clean);
  if (!match || (match[2]?.length ?? 0) > digits) {
    throw new Error(label + " must be a non-negative amount with up to " + digits + " decimals (" + code + ")");
  }
  if (match[1].length > 16) throw new Error(label + " exceeds the safe money range");
  const amount = BigInt(match[1] + (match[2] ?? "").padEnd(digits, "0"));
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(label + " exceeds the safe money range");
  if (positive && amount === 0n) throw new Error(label + " must be greater than zero");
  return Number(amount);
}

export function minorDecimal(value, code) {
  const digits = minorDigits(code);
  if (value === null || value === undefined) return "";
  if (!Number.isSafeInteger(value)) throw new Error("Money amount exceeds the safe integer range");
  const sign = value < 0 ? "-" : "";
  const text = String(Math.abs(value)).padStart(digits + 1, "0");
  if (digits === 0) return sign + text;
  return sign + text.slice(0, -digits) + "." + text.slice(-digits);
}

export function formatMoney(value, code, locale) {
  if (value === null || value === undefined) return "—";
  const digits = minorDigits(code);
  const [whole, fraction] = minorDecimal(value, code).split(".");
  const integer = whole === "-0" ? -0 : BigInt(whole);
  const currency = new Intl.NumberFormat(locale, {
    style: "currency", currency: code, minimumFractionDigits: digits, maximumFractionDigits: digits
  });
  const decimal = new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: Math.max(1, digits) });
  return currency.formatToParts(integer).map((part) =>
    part.type === "fraction" ? decimal.format(Number(fraction)) : part.value
  ).join("");
}
