import { runKitchenScenario, verifyKitchenScenario } from "./engine.mjs";
import { formatMoney } from "../shared/money.mjs";
import { createLocalizer, formatDate } from "../shared/locale.mjs";
import { messages } from "./messages.mjs";

const $ = (id) => document.getElementById(id);
let language = createLocalizer(messages);
let scenario;
let report;
let fictional = false;
let busy = false;

function node(tag, text) {
  const value = document.createElement(tag);
  if (text !== undefined) value.textContent = text;
  return value;
}

function table(title, headings, rows) {
  const section = node("section");
  const heading = node("h2", title);
  const scroll = node("div");
  scroll.className = "table-scroll";
  const grid = node("table");
  const header = grid.createTHead().insertRow();
  for (const text of headings) {
    const cell = node("th", text);
    cell.scope = "col";
    header.append(cell);
  }
  const body = grid.createTBody();
  for (const row of rows) {
    const entry = body.insertRow();
    for (const cell of row) entry.insertCell().textContent = cell;
  }
  scroll.append(grid);
  section.append(heading, scroll);
  return section;
}

function render() {
  const { t, locale } = language;
  $("scenarioState").textContent = scenario ? t(fictional ? "demoOnly" : "own") : "";
  $("export").disabled = !report || busy;
  $("review").hidden = !report?.purchase || report.purchase.evaluation.policy_status === "BLOCKED";
  const results = $("results");
  results.replaceChildren();
  if (!report) return;

  const demand = report.demand.evaluation;
  const numbers = new Intl.NumberFormat(locale, {maximumFractionDigits:6});
  const quantity = (value, unit) => value === null ? "—" : numbers.format(value) + " " + unit;
  const money = (value) => formatMoney(value, demand.currency, locale);
  results.append(node("p", t("date") + " · " + formatDate(demand.as_of, locale)));
  results.append(table(t(demand.status), ["ingredient","forecast","stock","reorder"].map((key) => t(key)),
    demand.lines.map((line) => [line.ingredient_name, quantity(line.forecast_quantity, line.purchase_unit ?? line.forecast_unit ?? ""),
      quantity(line.on_hand, line.purchase_unit ?? ""), quantity(line.reorder_quantity, line.purchase_unit ?? "")])));
  if (report.purchase) {
    const purchase = report.purchase.evaluation;
    const rows = purchase.lines.flatMap((line) => [
      ...(line.selected ? [[line.description, line.selected.supplier, money(line.selected.landed_total_minor), t("choice")]] : []),
      ...line.alternatives.map((quote) => [line.description, quote.supplier, money(quote.landed_total_minor), t("alternatives")]),
      ...line.excluded.map((quote) => [line.description, quote.supplier, "—", t("excluded") + " · " + quote.reason])
    ]);
    results.append(table(t("offers"), ["ingredient","supplier","total","policy"].map((key) => t(key)), rows));
    results.append(node("p", t(purchase.policy_status)));
    if (report.purchase.approval) results.append(node("p", t("recorded", {name:report.purchase.approval.approved_by})));
  }
  if (report.margin) {
    const percent = new Intl.NumberFormat(locale, { style:"percent", maximumFractionDigits:2 });
    results.append(table(t("margins"), ["dish","menu","cost","foodCost","contribution"].map((key) => t(key)),
      report.margin.evaluation.recipes.map((recipe) => [
        recipe.recipe_name, money(recipe.menu_price_minor),
        recipe.cost_per_portion_minor === null ? t("missing") : money(recipe.cost_per_portion_minor),
        recipe.food_cost_pct === null ? "—" : percent.format(recipe.food_cost_pct / 100), money(recipe.ingredient_margin_minor)
      ])));
  }
}

function localize() {
  language = createLocalizer(messages, $("language").value ? [$("language").value] : undefined);
  document.documentElement.lang = language.language;
  document.documentElement.dir = language.direction;
  document.title = "LEGION · " + language.t("title");
  for (const element of document.querySelectorAll("[data-t]")) element.textContent = language.t(element.dataset.t);
  $("status").textContent = "";
  render();
}

function loadPlan(input, demo) {
  const portions = $("portions");
  portions.replaceChildren();
  for (const row of input.demand.sales_plan) {
    const name = input.demand.recipes.find((recipe) => recipe.recipe_id === row.recipe_id)?.recipe_name;
    const label = node("label", name || row.recipe_id);
    const field = node("input");
    field.type = "number";
    field.min = "0";
    field.step = "1";
    field.required = true;
    field.value = row.portions;
    field.setAttribute("aria-label", language.t("portions") + " · " + label.textContent);
    label.append(field);
    portions.append(label);
  }
  scenario = input;
  fictional = demo;
}

async function operation(task) {
  if (busy) return;
  busy = true;
  const controls = [...document.querySelectorAll("button,input,select")];
  const states = controls.map((control) => control.disabled);
  for (const control of controls) control.disabled = true;
  $("status").textContent = language.t("busy");
  $("details").hidden = true;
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

async function loadDemo() {
  const response = await fetch("./demo-kwd.json");
  if (!response.ok) throw new Error("Demo file unavailable");
  const input = await response.json();
  report = await runKitchenScenario(input);
  loadPlan(input, true);
}

function bindFile(id, handler) {
  $(id).addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    operation(async () => {
      if (file.size > 2 * 1024 * 1024) throw new Error("JSON file exceeds 2 MiB");
      return handler(JSON.parse(await file.text()));
    });
  });
}

$("language").addEventListener("change", localize);
$("demo").addEventListener("click", () => operation(loadDemo));
bindFile("scenario", async (input) => {
  report = await runKitchenScenario(input);
  loadPlan(input, false);
});
bindFile("verify", async (input) => language.t(await verifyKitchenScenario(input) ? "verified" : "invalid"));
$("plan").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!scenario) return;
  operation(async () => {
    const input = structuredClone(scenario);
    const fields = $("portions").querySelectorAll("input");
    input.demand.sales_plan.forEach((row, index) => { row.portions = fields[index].valueAsNumber; });
    report = null;
    report = await runKitchenScenario(input);
    scenario = input;
  });
});
$("portions").addEventListener("input", () => {
  report = null;
  render();
});
$("review").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("reviewer").value.trim();
  if (name && report?.purchase) operation(async () => {
    report = await runKitchenScenario(scenario, {
      approval: {approved_by:name, approved_at:new Date().toISOString()}
    });
  });
});
$("export").addEventListener("click", () => {
  if (!report) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2) + "\n"], {type:"application/json"}));
  const link = node("a");
  link.href = url;
  link.download = "legion-kitchen-operations.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

localize();
operation(loadDemo);
