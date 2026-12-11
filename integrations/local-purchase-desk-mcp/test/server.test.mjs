import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";

import { Client, StdioClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";

import { createServer } from "../server.mjs";
import { registerPurchaseDeskTools } from "../tools.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..");
const repoRoot = resolve(packageRoot, "../../..");
const samplePath = join(repoRoot, "apps/purchase-desk/sample-input.json");
const sampleInput = JSON.parse(await readFile(samplePath, "utf8"));

let handler;
let httpClient;
let httpTransport;
let stdioClient;

before(async () => {
  handler = createMcpHandler(createServer);
  httpTransport = new (await import("@modelcontextprotocol/client")).StreamableHTTPClientTransport(
    new URL("http://legion-local.test/mcp"),
    {
      fetch: (url, init) => handler.fetch(new Request(url, init))
    }
  );
  httpClient = new Client(
    { name: "legion-local-mcp-tests", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } }
  );
  await httpClient.connect(httpTransport);
});

after(async () => {
  if (httpClient) await httpClient.close();
  if (handler) await handler.close();
  if (stdioClient) await stdioClient.close();
});

test("advertises only the three local, idempotent tools", async () => {
  const { tools } = await httpClient.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    [
      "create_purchase_receipt",
      "evaluate_purchase_request",
      "verify_purchase_receipt"
    ]
  );
  for (const tool of tools) {
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.equal(tool.annotations?.idempotentHint, true);
    assert.equal(tool.annotations?.destructiveHint, false);
    assert.equal(tool.annotations?.openWorldHint, false);
  }
});

test("evaluates the local sample and fails closed on unknown shipping", async () => {
  const result = await httpClient.callTool({
    name: "evaluate_purchase_request",
    arguments: { input: sampleInput }
  });

  assert.equal(result.isError, undefined);
  const evaluation = result.structuredContent;
  assert.equal(evaluation.contract, "legion-purchase-decision/1");
  assert.equal(evaluation.policy_status, "APPROVAL_REQUIRED");
  assert.equal(evaluation.lines.length, 3);

  const tomatoes = evaluation.lines.find((line) => line.item_id === "TOM-10");
  assert.equal(tomatoes.selected.quote_id, "TOM-A");
  assert.ok(tomatoes.excluded.some((quote) =>
    quote.quote_id === "TOM-C" && quote.reason === "UNKNOWN_SHIPPING_COST"
  ));
});

test("creates a deterministic receipt with no approval, then verifies it", async () => {
  const createdAt = "2026-12-11T12:00:00.000Z";
  const first = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: { input: sampleInput, created_at: createdAt }
  });
  const second = await httpClient.callTool({
    name: "create_purchase_receipt",
    arguments: { input: sampleInput, created_at: createdAt }
  });

  assert.equal(first.isError, undefined);
  assert.equal(first.structuredContent.digest, second.structuredContent.digest);
  assert.equal(first.structuredContent.approval, null);

  const verified = await httpClient.callTool({
    name: "verify_purchase_receipt",
    arguments: { receipt: first.structuredContent }
  });
  assert.equal(verified.structuredContent.valid, true);
  assert.equal(verified.structuredContent.integrity_valid, true);
  assert.equal(verified.structuredContent.recalculation_matches, true);
});

test("detects a tampered receipt without claiming supplier authenticity", async () => {
  const receipt = {
    contract: "legion-purchase-decision/1",
    created_at: "2026-12-11T12:00:00.000Z",
    input: sampleInput,
    evaluation: { forged: true },
    approval: null,
    digest: "0".repeat(64)
  };

  const result = await httpClient.callTool({
    name: "verify_purchase_receipt",
    arguments: { receipt }
  });
  assert.equal(result.structuredContent.valid, false);
  assert.equal(result.structuredContent.integrity_valid, false);
});

test("rejects malformed or out-of-contract requests at the MCP boundary", async () => {
  const result = await httpClient.callTool({
    name: "evaluate_purchase_request",
    arguments: { input: { ...sampleInput, contract: "other/contract" } }
  });
  assert.equal(result.isError, true);
});

test("launches and answers over real stdio", async () => {
  stdioClient = new Client(
    { name: "legion-stdio-smoke-test", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } }
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(packageRoot, "server.mjs")],
    cwd: repoRoot
  });
  await stdioClient.connect(transport);

  const { tools } = await stdioClient.listTools();
  assert.ok(tools.some((tool) => tool.name === "evaluate_purchase_request"));

  const result = await stdioClient.callTool({
    name: "evaluate_purchase_request",
    arguments: { input: sampleInput }
  });
  assert.equal(result.structuredContent.policy_status, "APPROVAL_REQUIRED");
});
