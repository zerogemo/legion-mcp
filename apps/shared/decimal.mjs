// Convert the canonical decimal spelling of a JSON number into an exact ratio.
export function decimalRatio(value) {
  if (!Number.isFinite(value) || value < 0) throw new Error("Expected a finite non-negative decimal");
  const [mantissa, exponent = "0"] = String(value).split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const scale = fraction.length - Number(exponent);
  const integer = BigInt(whole + fraction);
  if (scale < 0) return [integer * 10n ** BigInt(-scale), 1n];
  return [integer, 10n ** BigInt(scale)];
}

export function checkedInteger(value, label) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(label + " exceeds the safe integer range");
  }
  return Number(value);
}
