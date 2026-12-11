const CACHE = "legion-kitchen-margin-watch-v2";
const ASSETS = [
  "../shared/money.mjs", "../shared/currencies.mjs", "../shared/decimal.mjs", "../shared/csv.mjs",
  "./", "./index.html", "./engine.mjs", "./recipe-csv.mjs",
  "./sample-recipes.csv", "./recipe-template.csv", "./manifest.webmanifest", "./icon.svg",
  "../purchase-desk/engine.mjs", "../purchase-desk/sample-input.json"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("legion-kitchen-margin-watch-v") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(event.request)).then((cached) =>
      cached || fetch(event.request).then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
    )
  );
});
