const CACHE = "legion-purchase-desk-v2";
const ASSETS = ["../shared/money.mjs", "../shared/currencies.mjs", "../shared/decimal.mjs", "../shared/csv.mjs", "./", "./index.html", "./engine.mjs", "./sample-input.json", "./manifest.webmanifest", "./icon.svg", "./csv.mjs", "./quote-template.csv", "./sample-quotes.csv", "./input.schema.json"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("legion-purchase-desk-v") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(event.request)).then((cached) => cached || fetch(event.request).then((response) => {
    if (response.ok && response.type === "basic") {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    }
    return response;
  })));
});
