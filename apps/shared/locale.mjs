export function createLocalizer(catalog, preferred = globalThis.navigator?.languages ?? [], fallback = "en") {
  const match = preferred.map((tag) => {
    try { return new Intl.Locale(tag); } catch { return null; }
  }).find((locale) => locale && Object.hasOwn(catalog, locale.language));
  const language = match?.language ?? fallback;
  const locale = match?.toString() ?? fallback;
  const direction = ["ar", "fa", "he", "ur"].includes(language) ? "rtl" : "ltr";
  function t(key, values = {}) {
    const template = catalog[language]?.[key] ?? catalog[fallback]?.[key];
    if (typeof template !== "string") throw new Error("Missing translation: " + key);
    return template.replace(/\{([a-zA-Z]+)\}/g, (token, variable) => Object.hasOwn(values, variable) ? String(values[variable]) : token);
  }
  return { language, locale, direction, t };
}

export function formatDate(date, locale) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(date + "T00:00:00Z"));
}
