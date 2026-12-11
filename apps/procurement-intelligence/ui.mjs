import { createReceipt, verifyReceipt } from "../purchase-desk/engine.mjs";
import { parseQuoteCsv } from "../purchase-desk/csv.mjs";
import { formatMoney } from "../shared/money.mjs";
import { createLocalizer, formatDate } from "../shared/locale.mjs";
import { messages } from "./messages.mjs";

const $ = (id) => document.getElementById(id);
let language = createLocalizer(messages);
let receipt;
let fictional = false;
let busy = false;

function render() {
  const { locale, t } = language;
  $("context").textContent = "";
  $("policy").textContent = "";
  $("recorded").textContent = "";
  $("offers").hidden = !receipt;
  $("review").hidden = !receipt || receipt.evaluation.policy_status === "BLOCKED";
  $("quotes").disabled = !receipt;
  $("export").disabled = !receipt;
  const rows = $("offers").tBodies[0];
  rows.replaceChildren();
  if (!receipt) return;

  const result = receipt.evaluation;
  const money = (value) => formatMoney(value, result.currency, locale);
  $("context").textContent = [fictional ? t("demoOnly") : t("own"), result.request_id, formatDate(result.as_of, locale)].join(" · ");
  $("policy").textContent = [t(result.policy_status), t("purchaseTotal") + " " + money(result.grand_total_minor)].join(" · ");
  if (receipt.approval) $("recorded").textContent = t("recorded", {name:receipt.approval.approved_by});
  for (const line of result.lines) {
    const data = [
      ...(line.selected ? [[line.selected.supplier, money(line.selected.landed_total_minor), t("choice")]] :
        [["—","—",t("noOffer")]]),
      ...line.alternatives.map((quote) => [quote.supplier, money(quote.landed_total_minor), t("alternatives")]),
      ...line.excluded.map((quote) => [quote.supplier, "—", t("excluded") + " · " + quote.reason])
    ];
    for (const values of data) {
      const row = rows.insertRow();
      for (const value of [line.description, ...values]) row.insertCell().textContent = value;
    }
  }
}

function localize() {
  const selected = $("language").value;
  language = createLocalizer(messages, selected ? [selected] : undefined);
  document.documentElement.lang = language.language;
  document.documentElement.dir = language.direction;
  document.title = "LEGION · " + language.t("procurementTitle");
  for (const element of document.querySelectorAll("[data-t]")) element.textContent = language.t(element.dataset.t);
  $("status").textContent = "";
  render();
}

async function operation(task) {
  if (busy) return;
  busy = true;
  const controls = [...document.querySelectorAll("button,input,select")];
  const states = controls.map((control) => control.disabled);
  for (const control of controls) control.disabled = true;
  $("details").hidden = true;
  $("status").textContent = language.t("busy");
  try {
    $("status").textContent = await task() ?? "";
  } catch (error) {
    $("status").textContent = language.t("error");
    $("details").querySelector("pre").textContent = error.message;
    $("details").hidden = false;
  } finally {
    busy = false;
    controls.forEach((control, index) => { control.disabled = states[index]; });
    render();
  }
}

function bindFile(id, handler) {
  $(id).addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    operation(async () => {
      if (file.size > 2 * 1024 * 1024) throw new Error("File exceeds 2 MiB");
      return handler(await file.text());
    });
  });
}

async function loadDemo() {
  const response = await fetch("../purchase-desk/sample-input.json");
  if (!response.ok) throw new Error("Demo file unavailable");
  receipt = await createReceipt(await response.json());
  fictional = true;
}

$("language").addEventListener("change", localize);
$("demo").addEventListener("click", () => operation(loadDemo));
bindFile("request", async (text) => {
  receipt = await createReceipt(JSON.parse(text));
  fictional = false;
});
bindFile("quotes", async (text) => {
  if (!receipt) return;
  const input = receipt.input;
  const quotes = parseQuoteCsv(text, input.items, input.request);
  receipt = await createReceipt({...input, quotes});
});
bindFile("verify", async (text) => language.t((await verifyReceipt(JSON.parse(text))).valid ? "verified" : "invalid"));
$("review").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("reviewer").value.trim();
  if (receipt && name) operation(async () => {
    receipt = await createReceipt(receipt.input, { approval:{approved_by:name, approved_at:new Date().toISOString()} });
  });
});
$("export").addEventListener("click", () => {
  if (!receipt) return;
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2) + "\n"], {type:"application/json"}));
  link.href = url;
  link.download = "legion-purchase-receipt.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

localize();
operation(loadDemo);
