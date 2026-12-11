const CACHE="legion-kitchen-cycle-v1";
const ASSETS=[
  "./","./index.html","./app.mjs","./engine.mjs","./manifest.webmanifest","./icon.svg",
  "../purchase-desk/engine.mjs","../purchase-desk/csv.mjs",
  "../kitchen-demand-planner/engine.mjs","../kitchen-demand-planner/csv.mjs",
  "../kitchen-margin-watch/engine.mjs","../kitchen-margin-watch/recipe-csv.mjs",
  "../kitchen-margin-watch/sample-recipes.csv",
  "../kitchen-demand-planner/sample-sales-plan.csv","../kitchen-demand-planner/sample-stock.csv",
  "../../integrations/local-purchase-desk-mcp/examples/kitchen-cycle-supplier-quotes.example.csv"
];
self.addEventListener("install",(event)=>{
  event.waitUntil(caches.open(CACHE).then((cache)=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",(event)=>{
  event.waitUntil(caches.keys().then((keys)=>Promise.all(keys.filter((key)=>key!==CACHE).map((key)=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",(event)=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith(caches.match(event.request).then((cached)=>cached||fetch(event.request).then((response)=>{
    if(response.ok&&response.type==="basic"){
      const copy=response.clone();
      caches.open(CACHE).then((cache)=>cache.put(event.request,copy));
    }
    return response;
  })));
});
