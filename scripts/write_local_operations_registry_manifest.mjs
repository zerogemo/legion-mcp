#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = resolve(process.argv[2] || "dist/legion-operations-local-v0.2.0.mcpb");
const outputPath = resolve(process.argv[3] || "dist/server.json");
const packageJson = JSON.parse(await readFile(join(repoRoot, "integrations/local-purchase-desk-mcp/package.json"), "utf8"));
const file = await readFile(bundlePath);
const sha256 = createHash("sha256").update(file).digest("hex");
const tag = `legion-operations-v${packageJson.version}`;
const assetName = basename(bundlePath);
const identifier = `https://github.com/zerogemo/legion-mcp/releases/download/${tag}/${assetName}`;

const server = {
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  name: "io.github.zerogemo/legion-operations-local",
  title: "LEGION Operations Local",
  description: "Local supplier quote evaluation, kitchen demand forecasting, purchase receipt verification and recipe margin evidence for MCP-compatible AI clients.",
  version: packageJson.version,
  websiteUrl: "https://github.com/zerogemo/legion-mcp/tree/main/integrations/local-purchase-desk-mcp",
  repository: {
    url: "https://github.com/zerogemo/legion-mcp",
    source: "github"
  },
  packages: [
    {
      registryType: "mcpb",
      identifier,
      fileSha256: sha256,
      transport: {
        type: "stdio"
      }
    }
  ]
};

await writeFile(outputPath, JSON.stringify(server, null, 2) + "\n");
console.log(JSON.stringify({
  server_name: server.name,
  version: server.version,
  bundle: bundlePath,
  bytes: file.length,
  sha256,
  identifier,
  server_json: outputPath
}, null, 2));
