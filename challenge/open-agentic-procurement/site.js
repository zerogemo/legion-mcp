// Boot the official pinned runtime only after the standalone page is usable.
const status=document.querySelector("#assistant-status");
const siteBase=new URL("./",import.meta.url).href;
try {
  const {boot}=await import("./runtime/index.js");
  await boot("#agent-app",{originUrl:siteBase,sandboxWorkerUrl:new URL("runtime/sandbox-worker.js",siteBase).href});
  status.textContent="Assistant loaded. Choose your own provider and low spending limit in AI model settings. No LEGION key or payment is used.";
}catch(error){
  status.textContent="Assistant could not load. The local comparison interface below still works; run prepare.sh to install the pinned runtime.";
  console.error("Open agentic runtime startup failed",error);
}
