#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  deriveIngredientCosts,
  createMarginReport,
  verifyMarginReport
} from "../apps/kitchen-margin-watch/engine.mjs";
import { parseRecipeCsv } from "../apps/kitchen-margin-watch/recipe-csv.mjs";

const HELP = `LEGION Kitchen Margin CLI

Verify a Purchase Desk receipt, cost a menu from recipe CSV and export a portable report.

Usage:
  node scripts/kitchen-margin.mjs --receipt receipt.json --recipes menu.csv --out report.json
  node scripts/kitchen-margin.mjs --verify report.json

Options:
  --receipt PATH       Purchase Desk JSON receipt (integrity + recalculation verified)
  --recipes PATH       Recipe / portion CSV
  --out PATH           JSON evidence report output path
  --csv-out PATH       Optional summary CSV output path
  --target PERCENT     Target food-cost percentage (default: 30)
  --round-to AMOUNT    Selling-price rounding increment (default: 0.05)
  --as-of YYYY-MM-DD   Analysis date (defaults to source receipt date)
  --force              Replace output files if they already exist
  --verify PATH        Verify an exported Kitchen Margin JSON report
  --help               Show this help

No network access or third-party packages are used.
`;

function parseArgs(argv) {
  const values = {};
  const flags = new Set(["--force","--help"]);
  for (let i=0;i<argv.length;i++) {
    const key=argv[i];
    if (flags.has(key)) { values[key.slice(2)]=true; continue; }
    if (!key.startsWith("--")) throw new Error("Unexpected argument: " + key);
    const value=argv[++i];
    if (!value || value.startsWith("--")) throw new Error("Missing value for " + key);
    values[key.slice(2)]=value;
  }
  return values;
}
function decimalMinor(value, label) {
  const text=String(value);
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text)) throw new Error(label + " must be a non-negative amount with up to 2 decimals");
  const [whole,fraction=""]=text.split(".");
  const result=Number(whole)*100+Number((fraction+"00").slice(0,2));
  if (!Number.isSafeInteger(result) || result<1) throw new Error(label + " must be greater than zero and within the safe range");
  return result;
}
function csvCell(value) {
  const text=value===null||value===undefined?"":String(value);
  return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;
}
function summaryCsv(evaluation) {
  const columns=["recipe_id","recipe_name","status","currency","menu_price","cost_per_portion","food_cost_pct","ingredient_margin","ingredient_margin_pct","target_menu_price","price_gap","missing_costs"];
  const rows=[columns.join(",")];
  for (const recipe of evaluation.recipes) {
    const money=(minor)=>minor===null||minor===undefined?"":(minor/100).toFixed(2);
    const values={
      recipe_id:recipe.recipe_id,recipe_name:recipe.recipe_name,status:recipe.status,
      currency:evaluation.currency,menu_price:money(recipe.menu_price_minor),
      cost_per_portion:money(recipe.cost_per_portion_minor),
      food_cost_pct:recipe.food_cost_pct ?? "",
      ingredient_margin:money(recipe.ingredient_margin_minor),
      ingredient_margin_pct:recipe.ingredient_margin_pct ?? "",
      target_menu_price:money(recipe.target_menu_price_minor),
      price_gap:money(recipe.price_gap_minor),
      missing_costs:recipe.missing.map((item)=>item.ingredient_id+":"+item.reason).join(";")
    };
    rows.push(columns.map((key)=>csvCell(values[key])).join(","));
  }
  return rows.join("\r\n")+"\r\n";
}
async function writeOutput(path, content, force) {
  const destination=resolve(path);
  await writeFile(destination,content,{encoding:"utf8",flag:force?"w":"wx"});
  return destination;
}

async function main() {
  const args=parseArgs(process.argv.slice(2));
  if (args.help) { process.stdout.write(HELP); return; }

  if (args.verify) {
    const report=JSON.parse(await readFile(resolve(args.verify),"utf8"));
    const result=await verifyMarginReport(report);
    process.stdout.write(JSON.stringify(result,null,2)+"\n");
    if (!result.valid) process.exitCode=1;
    return;
  }

  if (!args.receipt || !args.recipes || !args.out) {
    process.stdout.write(HELP);
    throw new Error("--receipt, --recipes and --out are required");
  }

  const receipt=JSON.parse(await readFile(resolve(args.receipt),"utf8"));
  const recipeCsv=await readFile(resolve(args.recipes),"utf8");
  const snapshot=await deriveIngredientCosts(receipt);
  const recipes=parseRecipeCsv(recipeCsv);
  const target=Number(args.target ?? 30);
  if (!Number.isFinite(target) || target<=0 || target>=100) throw new Error("--target must be greater than 0 and below 100");
  const asOf=args["as-of"] ?? snapshot.as_of;
  const input={
    contract:"legion-kitchen-margin/1",
    as_of:asOf,
    currency:snapshot.currency,
    target_food_cost_pct:target,
    price_rounding_minor:decimalMinor(args["round-to"] ?? "0.05","--round-to"),
    recipes
  };
  const report=await createMarginReport(input,snapshot);
  const verification=await verifyMarginReport(report);
  if (!verification.valid) throw new Error("Generated report failed self-verification: "+verification.errors.join(", "));
  const jsonPath=await writeOutput(args.out,JSON.stringify(report,null,2)+"\n",args.force);
  let csvPath=null;
  if (args["csv-out"]) csvPath=await writeOutput(args["csv-out"],summaryCsv(report.evaluation),args.force);
  const summary={
    status:"verified",
    output:jsonPath,
    csv_output:csvPath,
    source_receipt_digest:snapshot.source_receipt_digest,
    recipe_count:report.evaluation.recipe_count,
    complete_recipe_count:report.evaluation.complete_recipe_count,
    recipes_requiring_price_review:report.evaluation.price_review_count,
    recipes_with_missing_costs:report.evaluation.missing_cost_recipe_count,
    report_digest:report.digest
  };
  process.stdout.write(JSON.stringify(summary,null,2)+"\n");
}
main().catch((error)=>{
  process.stderr.write("LEGION Kitchen Margin CLI: "+error.message+"\n");
  process.exitCode=1;
});
