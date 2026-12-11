import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createReceipt } from "../apps/purchase-desk/engine.mjs";
import { verifyMarginReport } from "../apps/kitchen-margin-watch/engine.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const cli = join(root,"scripts","kitchen-margin.mjs");
const purchaseInput = JSON.parse(await readFile(join(root,"apps/purchase-desk/sample-input.json"),"utf8"));
const recipeCsv = await readFile(join(root,"apps/kitchen-margin-watch/sample-recipes.csv"),"utf8");

test("CLI help is available without input files", () => {
  const result = execFileSync(process.execPath,[cli,"--help"],{encoding:"utf8"});
  assert.match(result,/LEGION Kitchen Margin CLI/);
  assert.match(result,/--verify PATH/);
});

test("CLI exports a verifiable JSON report and a menu CSV, then refuses silent overwrite", async () => {
  const directory = await mkdtemp(join(tmpdir(),"legion-kitchen-margin-"));
  try {
    const receipt = await createReceipt(purchaseInput,{created_at:"2026-12-11T00:00:00.000Z"});
    const receiptPath = join(directory,"purchase-receipt.json");
    const recipePath = join(directory,"recipes.csv");
    const reportPath = join(directory,"margin-report.json");
    const csvPath = join(directory,"menu-report.csv");
    await writeFile(receiptPath,JSON.stringify(receipt),"utf8");
    await writeFile(recipePath,recipeCsv,"utf8");

    const stdout = execFileSync(process.execPath,[
      cli,"--receipt",receiptPath,"--recipes",recipePath,
      "--out",reportPath,"--csv-out",csvPath,"--target","30"
    ],{encoding:"utf8"});
    const summary = JSON.parse(stdout);
    assert.equal(summary.status,"verified");
    assert.equal(summary.recipe_count,3);
    assert.equal(summary.recipes_with_missing_costs,1);

    const report = JSON.parse(await readFile(reportPath,"utf8"));
    assert.equal((await verifyMarginReport(report)).valid,true);
    const menuCsv = await readFile(csvPath,"utf8");
    assert.match(menuCsv,/SALAD-01/);
    assert.match(menuCsv,/CHICKEN-01/);

    const verifyOutput = execFileSync(process.execPath,[cli,"--verify",reportPath],{encoding:"utf8"});
    assert.equal(JSON.parse(verifyOutput).valid,true);

    assert.throws(
      () => execFileSync(process.execPath,[
        cli,"--receipt",receiptPath,"--recipes",recipePath,"--out",reportPath
      ],{encoding:"utf8"}),
      (error) => error.status === 1 && String(error.stderr).includes("already exists")
    );

    const forced = execFileSync(process.execPath,[
      cli,"--receipt",receiptPath,"--recipes",recipePath,"--out",reportPath,"--force"
    ],{encoding:"utf8"});
    assert.equal(JSON.parse(forced).status,"verified");
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
});
