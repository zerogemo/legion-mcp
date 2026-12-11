import { runKitchenProcurementCycleFromCsv } from "./engine.mjs";

const MAX_FILE_BYTES = 2_000_000;
const $ = (id) => document.getElementById(id);
const fileInputs = {
  recipes: $("recipes"),
  sales: $("sales"),
  stock: $("stock"),
  quotes: $("quotes")
};
const files = { recipes: null, sales: null, stock: null, quotes: null };
const demoUrls = {
  recipes: "../kitchen-margin-watch/sample-recipes.csv",
  sales: "../kitchen-demand-planner/sample-sales-plan.csv",
  stock: "../kitchen-demand-planner/sample-stock.csv",
  quotes: "../integrations/local-purchase-desk-mcp/examples/kitchen-cycle-supplier-quotes.example.csv"
};
let latestResult = null;

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
$("asOf").value = localDate();
for (const el of document.querySelectorAll(".currencyLabel")) {
  $("currency").addEventListener("change", () => { el.textContent = $("currency").value; });
}
$("currency").addEventListener("change", () => {
  document.querySelectorAll(".currencyLabel").forEach((el) => { el.textContent = $("currency").value; });
});

function statusClass(status) {
  if (["READY_FOR_HUMAN_REVIEW"].includes(status)) return "ok";
  if (["BLOCKED_INCOMPLETE_STOCK","PURCHASE_POLICY_BLOCKED","DEMAND_REPORT_INVALID","MARGIN_REPORT_INVALID"].includes(status)) return "fail";
  return "warn";
}
function formatMoney(minor, currency = $("currency").value) {
  if (minor === null || minor === undefined || !Number.isFinite(Number(minor))) return "Unknown";
  return new Intl.NumberFormat(undefined,{style:"currency",currency}).format(Number(minor)/100);
}
function number(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat(undefined,{maximumFractionDigits:digits}).format(Number(value));
}
function setFileState(key, text, ok) {
  const state = $(`${key}State`);
  state.textContent = text;
  state.className = `fileState ${ok ? "ok" : "bad"}`;
}
function refreshRunButton() {
  $("runCycle").disabled = !(files.recipes && files.sales && files.stock);
}

async function readFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} exceeds the 2 MB limit.`);
  return file.text();
}
for (const [key, element] of Object.entries(fileInputs)) {
  element.addEventListener("change", async () => {
    const file = element.files?.[0] ?? null;
    files[key] = null;
    if (!file) {
      $(`${key}State`).textContent = key === "quotes" ? "Optional · not loaded" : "Required · not loaded";
      $(`${key}State`).className = "fileState";
      refreshRunButton();
      return;
    }
    try {
      const content = await readFile(file);
      files[key] = { name: file.name, text: content };
      setFileState(key, `${file.name} · ${number(file.size/1024,1)} KB · loaded locally`, true);
    } catch (error) {
      element.value = "";
      setFileState(key, error.message, false);
    }
    refreshRunButton();
  });
}

async function loadDemo() {
  $("loadDemo").disabled = true;
  $("runState").textContent = "Loading fictional sample CSVs locally…";
  try {
    for (const [key,url] of Object.entries(demoUrls)) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Sample ${key} could not be loaded (HTTP ${response.status}).`);
      const text = await response.text();
      if (text.length > MAX_FILE_BYTES) throw new Error(`Sample ${key} exceeds 2 MB.`);
      files[key] = { name: url.split("/").pop(), text };
      setFileState(key, `${files[key].name} · ${number(new Blob([text]).size/1024,1)} KB · demo loaded locally`, true);
      fileInputs[key].value = "";
    }
    refreshRunButton();
    $("runState").textContent = "Fictional demo ready. Change policy values if needed, then run.";
  } catch (error) {
    $("runState").textContent = error.message;
  } finally {
    $("loadDemo").disabled = false;
  }
}
$("loadDemo").addEventListener("click",loadDemo);

function toMinor(value, label, optional = false) {
  const raw = String(value ?? "").trim();
  if (optional && !raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be a non-negative number.`);
  const minor = Math.round((n + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(minor)) throw new Error(`${label} is outside the safe money range.`);
  return minor;
}
function readInteger(id,label,min,max,optional=false) {
  const raw = $(id).value.trim();
  if(optional && !raw) return null;
  const n=Number(raw);
  if(!Number.isInteger(n) || n<min || n>max) throw new Error(`${label} must be an integer between ${min} and ${max}.`);
  return n;
}
function buildInput() {
  if (!files.recipes || !files.sales || !files.stock) throw new Error("Recipe, portion plan and physical stock CSV files are required.");
  const currency=$("currency").value;
  const allowedSuppliers=$("suppliers").value.split(",").map(x=>x.trim()).filter(Boolean);
  return {
    as_of:$("asOf").value,
    request_id:$("requestId").value.trim(),
    currency,
    tax_basis:$("taxBasis").value,
    budget_minor:toMinor($("budget").value,"Budget",true),
    approval_threshold_minor:toMinor($("approval").value,"Approval threshold",true),
    min_comparable_quotes:readInteger("minQuotes","Minimum comparable quotes",1,15),
    max_delivery_days:readInteger("maxDelivery","Maximum delivery days",0,365,true),
    allowed_suppliers:allowedSuppliers,
    safety_buffer_pct:Number($("buffer").value),
    target_food_cost_pct:Number($("foodCost").value),
    price_rounding_minor:toMinor($("rounding").value,"Price rounding increment"),
    created_at:new Date().toISOString(),
    recipes_csv:files.recipes.text,
    sales_plan_csv:files.sales.text,
    stock_csv:files.stock.text,
    quotes_csv:files.quotes?.text ?? ""
  };
}

function el(tag, text, className) {
  const node=document.createElement(tag);
  if(text!==undefined && text!==null) node.textContent=String(text);
  if(className) node.className=className;
  return node;
}
function metric(label,value) {
  const card=el("div",undefined,"kv-item");
  card.append(el("span",label),el("b",value));
  return card;
}
function makeTable(headers, rows) {
  const wrap=el("div",undefined,"tablewrap");
  const table=el("table"), thead=el("thead"), hr=el("tr");
  for(const h of headers) hr.append(el("th",h));
  thead.append(hr); table.append(thead);
  const tbody=el("tbody");
  for(const row of rows) {
    const tr=el("tr");
    for(const cell of row) tr.append(el("td",cell));
    tbody.append(tr);
  }
  table.append(tbody);wrap.append(table);return wrap;
}
function stage(title,status,description,contentNode) {
  const card=el("section",undefined,"stage");
  const head=el("div",undefined,"stagehead");
  head.append(el("b",title),el("span",status,statusClass(status)));
  card.append(head);
  const body=el("div",undefined,"stagebody");
  if(description) body.append(el("p",description,"small"));
  if(contentNode) body.append(contentNode);
  card.append(body);return card;
}
function verificationNode(label,v) {
  return el("span",`${label}: ${v ? "PASS" : "FAIL"}`,v?"good":"badtext");
}
function render(result) {
  latestResult=result;
  $("empty").hidden=true;
  $("results").hidden=false;
  $("statusBadge").textContent=result.status.replaceAll("_"," ");
  $("statusBadge").className=`status ${statusClass(result.status)}`;
  $("resultTitle").textContent=result.status.replaceAll("_"," ");
  $("resultSub").textContent=result.created_at ?? "";
  const d=result.demand?.calculation;
  const lines=d?.lines ?? d?.ingredients ?? [];
  $("metricItems").textContent=String(lines.length || "—");
  $("metricReorders").textContent=String(d?.reorder_line_count ?? d?.purchase_request?.items?.length ?? "—");
  $("metricSelected").textContent=String(result.purchase?.evaluation?.lines?.filter(x=>x.selected)?.length ?? "—");
  $("metricMissing").textContent=String(result.missing_cost_recipes?.length ?? "—");
  const stages=$("stages"); stages.replaceChildren();

  if(result.demand) {
    const demandBody=document.createDocumentFragment();
    const demandSummary=el("div",undefined,"kv");
    demandSummary.append(
      metric("Demand status",result.demand.calculation.status),
      metric("Demand report",result.demand.verification.valid?"SHA + recalculation PASS":"FAILED"),
      metric("Reorder lines",result.demand.calculation.purchase_request?.items?.length ?? 0)
    );
    demandBody.append(demandSummary);
    const demandLines=result.demand.calculation.lines ?? [];
    if(demandLines.length) demandBody.append(makeTable(
      ["Ingredient","Required","Physical stock","Safety stock","Reorder","Status"],
      demandLines.map(line=>[
        line.ingredient_name ?? line.ingredient_id,
        `${number(line.forecast_quantity)} ${line.purchase_unit ?? ""}`,
        `${number(line.on_hand)} ${line.purchase_unit ?? ""}`,
        `${number(line.safety_stock)} ${line.purchase_unit ?? ""}`,
        line.reorder_quantity===null?"Blocked":`${number(line.reorder_quantity)} ${line.purchase_unit ?? ""}`,
        line.status ?? "—"
      ])
    ));
    if(result.purchase_request) demandBody.append(el("p",`Purchase Desk request ready: ${result.purchase_request.items.length} lines`,"good"));
    stages.append(stage("01 · Demand and physical stock",result.demand.calculation.status,
      result.demand.verification.valid?"The demand report was recalculated and verified.":"Demand report verification failed.",
      demandBody));
  }

  if(result.purchase) {
    const purchaseBody=document.createDocumentFragment();
    purchaseBody.append(el("div",`Policy status: ${result.purchase.evaluation.policy_status}`,"small"));
    const plines=result.purchase.evaluation.lines ?? [];
    purchaseBody.append(makeTable(
      ["Item","Selected quote","Supplier","Landed total","Status"],
      plines.map(line=>[
        line.description ?? line.item_id,
        line.selected?.quote_id ?? "No selection",
        line.selected?.supplier ?? "—",
        line.selected?.landed_total_minor===undefined?"—":formatMoney(line.selected.landed_total_minor),
        line.status ?? line.exclusion_reason ?? "—"
      ])
    ));
    const checks=el("div",undefined,"kv");
    checks.append(metric("Receipt digest",result.purchase.receipt.digest),
      metric("Receipt verification",result.purchase.verification.valid?"PASS":"FAIL"),
      metric("Approval",result.purchase.receipt.approval===null?"NONE":"PRESENT"));
    purchaseBody.append(checks);
    stages.append(stage("02 · Supplier quotes and purchase evidence",result.status,
      "This is an unapproved calculation receipt. It is not a purchase order.",
      purchaseBody));
  } else if(result.status==="QUOTES_REQUIRED") {
    stages.append(stage("02 · Supplier quotes","QUOTES_REQUIRED",
      "Add supplier quotes for the reorder item IDs, then run the cycle again.",
      el("p",`${result.purchase_request?.items?.length ?? 0} purchase request line(s) awaiting quotes.`)));
  } else if(result.status==="BLOCKED_INCOMPLETE_STOCK") {
    stages.append(stage("02 · Supplier quotes","BLOCKED",
      "Supplier comparison was not run because the physical stock snapshot is incomplete."));
  }

  if(result.menu) {
    const menuBody=document.createDocumentFragment();
    menuBody.append(makeTable(
      ["Recipe","Portion cost","Food cost","Suggested menu price","Status"],
      (result.menu.evaluation.recipes ?? []).map(recipe=>[
        recipe.recipe_name ?? recipe.recipe_id,
        recipe.cost_per_portion_minor===null?"Unknown":formatMoney(recipe.cost_per_portion_minor),
        recipe.food_cost_pct===null?"Unknown":`${number(recipe.food_cost_pct,1)}%`,
        recipe.suggested_menu_price_minor===null?"Unknown":formatMoney(recipe.suggested_menu_price_minor),
        recipe.status
      ])
    ));
    const checks=el("div",undefined,"kv");
    checks.append(metric("Margin report",result.menu.verification.margin_report_valid?"PASS":"FAIL"),
      metric("Source receipt",result.menu.verification.purchase_receipt_valid?"PASS":"FAIL"),
      metric("Cost snapshot linked",result.menu.verification.source_cost_snapshot_matches?"PASS":"FAIL"));
    menuBody.append(checks);
    stages.append(stage("03 · Recipe and menu margin",result.menu.verification.valid?"VERIFIED":"INVALID",
      "The menu report retains the source purchase receipt digest. Missing ingredient costs remain explicit.",
      menuBody));
  } else {
    stages.append(stage("03 · Recipe and menu margin","NOT RUN",
      result.status==="NO_REORDER_REQUIRED"
        ? "No supplier purchase is required. Existing verified purchase costs can be costed separately in Kitchen Margin Watch."
        : "Menu costing was not run because the purchase stage did not produce a usable verified receipt. No costs are invented."));
  }

  $("warnings").hidden=!(result.warnings?.length);
  $("warnings").textContent=(result.warnings??[]).join(" · ");
  if(result.next_step) $("runState").textContent=result.next_step;
  $("rawOutput").textContent=JSON.stringify(result,null,2);
  $("downloadReceipt").disabled=!result.purchase?.receipt;
  $("downloadMargin").disabled=!result.menu?.report;
}
function downloadJson(value, filename) {
  const blob=new Blob([JSON.stringify(value,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=el("a");a.href=url;a.download=filename;a.click();
  URL.revokeObjectURL(url);
}
$("runCycle").addEventListener("click",async()=>{
  $("runCycle").disabled=true;
  $("runState").textContent="Running the shared LEGION engine locally…";
  try{
    const input=buildInput();
    const result=await runKitchenProcurementCycleFromCsv(input);
    render(result);
    $("runState").textContent=result.next_step ?? "Cycle complete.";
  }catch(error){
    $("runState").textContent=error instanceof Error?error.message:"Cycle failed.";
  }finally{refreshRunButton();}
});
function refreshRunButton(){ $("runCycle").disabled=!(files.recipes&&files.sales&&files.stock); }
$("clear").addEventListener("click",()=>{
  for(const key of Object.keys(files)){files[key]=null;fileInputs[key].value="";$(`${key}State`).textContent=key==="quotes"?"Optional · not loaded":"Required · not loaded";$(`${key}State`).className="fileState";}
  latestResult=null;$("results").hidden=true;$("empty").hidden=false;$("statusBadge").textContent="NOT RUN";$("statusBadge").className="status warn";$("runState").textContent="Files cleared.";
  refreshRunButton();
});
$("downloadCycle").addEventListener("click",()=>latestResult&&downloadJson(latestResult,"legion-kitchen-cycle.json"));
$("downloadDemand").addEventListener("click",()=>latestResult?.demand?.report&&downloadJson(latestResult.demand.report,"legion-kitchen-demand-report.json"));
$("downloadReceipt").addEventListener("click",()=>latestResult?.purchase?.receipt&&downloadJson(latestResult.purchase.receipt,"legion-purchase-decision-receipt.json"));
$("downloadMargin").addEventListener("click",()=>latestResult?.menu?.report&&downloadJson(latestResult.menu.report,"legion-kitchen-margin-report.json"));
$("print").addEventListener("click",()=>window.print());
$("currency").addEventListener("change",()=>document.querySelectorAll(".currencyLabel").forEach(el=>el.textContent=$("currency").value));
$("loadDemo").addEventListener("click",async()=>{
  $("runState").textContent="Loading sample CSVs…";
  for(const [key,url] of Object.entries(demoUrls)){
    try{
      const response=await fetch(url);
      if(!response.ok)throw new Error(`HTTP ${response.status}`);
      const text=await response.text();
      if(text.length>MAX_FILE_BYTES)throw new Error("Sample exceeds 2 MB");
      files[key]={name:url.split("/").pop(),text};
      setFileState(key,`${files[key].name} · ${number(new Blob([text]).size/1024,1)} KB · demo loaded locally`,true);
    }catch(error){setFileState(key,error.message,false);}
  }
  refreshRunButton();
  $("runState").textContent="Fictional demo loaded. Run the kitchen cycle.";
});
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));}
