# MCP runtime transport compatibility — 2026-12-01

## Why this evidence is separate from the contract matrix

A valid `tools/list` schema does not prove that a transport proxy forwards the metadata needed to route a request. This snapshot records one reproducible compatibility defect in an MCP stdio-to-Streamable-HTTP proxy, its local fix, and live interoperability checks against a public modern-only server.

It is a transport interoperability observation, not a publisher security finding, certification, or claim of customer impact.

## Finding: LEGION Guard 0.2.7 dropped per-request HTTP metadata

**Reproduction target:** `https://protocolsoup.com/mcp`  
**Server identity:** `com.protocolsoup/protocol-sandbox` v1.0.0  
**Advertised MCP revision:** `2026-07-28`  
**Client:** `@modelcontextprotocol/client` 2.4.0, automatic negotiation

The server completed a modern `server/discover` response and advertised only `2026-07-28`. A direct client connection succeeded. The same client routed through LEGION Guard 0.2.7 failed before tool discovery with JSON-RPC `-32020`:

```text
the MCP-Protocol-Version header is required
```

This reproduces on a public endpoint, not only a local fixture.

### Root cause

The 0.2.7 stdio-to-HTTP bridge forwarded the JSON-RPC message but constructed the upstream `SessionMessage` without carrying `metadata.headers`. The modern Streamable HTTP request therefore lost the per-request version/method routing headers.

### Fix implemented in local release candidate 0.2.8

The bridge now translates the stdio-side protocol metadata into HTTP request metadata:

- `MCP-Protocol-Version` from `_meta.io.modelcontextprotocol/protocolVersion`;
- `Mcp-Method` from the JSON-RPC method;
- `Mcp-Name` for name-bearing methods;
- `Mcp-Param-*` only for parameter paths statically declared with `x-mcp-header` in the tool's input schema.

Invalid `x-mcp-header` declarations are not mirrored. Legacy 2025 messages retain the existing initialize/session path.

**Build:** `legion_guard-0.2.8-py3-none-any.whl`  
**SHA-256:** `424e4e5f4a2d70fb5597124fe4eb949ba9cdaa80e4f44b4a0db86b8d393b6b66`  
**Loaded proxy module SHA-256:** `25973031794012c41b8deeaaeba4b53d9d5d1291f716a78c9c452afdc516b447`

This is a locally built release candidate. It has not been published to PyPI or deployed to third-party clients.

## Live validation

### Modern-only public server

Direct TypeScript SDK 2.4.0 and the same client through the built 0.2.8 wheel both:

- negotiated `2026-07-28`;
- discovered the same seven tools;
- invoked the read-only `list_protocols` tool successfully;
- returned identical tool-name and response digests.

The tool returned ten protocol identifiers. The sorted ID digest was:

`91c7ec5eec172f9f6d77aa894764560d4bfa7f9021f82727f62b3a76aff87bfe`

The complete `list_protocols` text response was 4,440 bytes with SHA-256:

`fc871e83ee005f71aa4f1711a4cf2c8030ab68346c252385c4bf9756bf5dc77f`

The Python MCP SDK 2.3.0 in automatic mode, routed through the same 0.2.8 wheel, also negotiated `2026-07-28` and returned the same ten-ID catalog and response digest.

### Header enforcement control

A local stateless MCP fixture declared `x-mcp-header: message`.

- With the value in the JSON body but without `Mcp-Param-message`, the server returned HTTP 400 / JSON-RPC `-32020`.
- With the required header, the server returned HTTP 200 and the exact marker.

The direct TypeScript client and the built 0.2.8 proxy both passed the modern handshake and exact-marker call. The test also covers Unicode/control-value encoding, absent arguments, and rejection of invalid/duplicate schema header annotations.

### Legacy regression control

DexPaprika remained on the legacy `2025-11-25` exchange during this capture. Python MCP 2.3.0 and TypeScript MCP 2.4.0 in automatic mode, routed through 0.2.8, both retained the legacy fallback and successfully called the read-only `getNetworks` tool.

Both returned the same 35 network IDs and output-schema digest. The current 20-tool definition fingerprint still matched the LEGION-signed reference at leaf 53,894:

`90f383c49b2872a041999b6ebd7a24c83ea97397c293c10012a3858f30b844af`

A separate raw HTTP probe received HTTP 400 / `Mcp-Session-Id header is required` for 2026 stateless discovery and `tools/list` against this endpoint, while the 2025 initialize/initialized/tools/list control succeeded. This is recorded as an endpoint-specific compatibility snapshot, not a vulnerability or policy violation.

## Verification and trust boundaries

- 11 unit tests cover request metadata translation, nested annotated properties, primitive values, base64 encoding for unsafe values, absent fields, invalid schema annotations, duplicate header names, legacy requests, and malformed arguments.
- The built wheel was installed into an isolated target directory; the installed proxy file hash equals the source proxy file hash.
- Live Python and TypeScript client module files are SHA-256 fingerprinted.
- DexPaprika's signed tool-definition record verifies against the pinned LEGION root, its inclusion proof verifies, and the historical signed tree containing it is linked by RFC 6962 consistency to the current signed tree. The historical head's OpenTimestamps proof is cross-checked against Blockstream and mempool.space.
- The Bitcoin proof-of-work was not verified by a local Bitcoin Core full node.
- The TLOG signs the observed DexPaprika tool definition, not the current `getNetworks` response values. ProtocolSoup's response values are not TLOG-signed.
- ProtocolSoup did not have an independent LEGION TLOG signature checked in this capture.
- No customer impact, payment, willingness to pay, production SLA, or third-party deployment is established.

## Sources

- [MCP 2026-07-28 Streamable HTTP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/transports/streamable-http.mdx)
- [ProtocolSoup MCP endpoint documentation](https://docs.protocolsoup.com/protocols/mcp)
- [LEGION live compatibility evidence bundle](https://legion-api.com/tlog/contract-matrix/)

All probes against external MCP endpoints used read-only tools. No model API call or state-changing operation was performed.
