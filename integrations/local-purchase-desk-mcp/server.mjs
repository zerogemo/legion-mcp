#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { registerLocalOperationsTools } from "./tools.mjs";

export function createServer() {
  const server = new McpServer(
    {
      name: "legion-operations-local",
      version: "0.4.0"
    },
    {
      maxToolInputElements: 200_000
    }
  );

  registerLocalOperationsTools(server);
  return server;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
const isMain = invokedPath !== null && import.meta.url === pathToFileURL(invokedPath).href;

if (isMain) {
  // MCP stdio reserves stdout for protocol messages. Never log to stdout.
  serveStdio(createServer);
}
