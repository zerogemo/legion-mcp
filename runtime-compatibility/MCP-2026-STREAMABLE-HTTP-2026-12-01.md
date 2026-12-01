# MCP runtime transport compatibility — 2026-12-01

## Finding

LEGION Guard 0.2.7 dropped per-request HTTP metadata when bridging MCP stdio to Streamable HTTP. A modern-only endpoint reproduced the problem with TypeScript MCP SDK 2.4.0 in automatic negotiation:

- Direct client: modern negotiation succeeded.
- Same client via Guard 0.2.7: failed before tool discovery with JSON-RPC `-32020`, `the MCP-Protocol-Version header is required`.

**Reproduction endpoint:** `https://protocolsoup.com/mcp`  
**Server:** `com.protocolsoup/protocol-sandbox` v1.0.0  
**Advertised revision:** `2026-07-28`

## Root cause and correction

The 0.2.7 proxy forwarded the JSON-RPC message but created the upstream `SessionMessage` without `metadata.headers`. The modern HTTP transport therefore lost routing metadata.

The local Guard 0.2.8 release candidate now forwards:

- `MCP-Protocol-Version` from the modern stdio envelope;
- `Mcp-Method` for the JSON-RPC method;
- `Mcp-Name` for name-bearing methods;
- `Mcp-Param-*` only for schema-declared `x-mcp-header` paths.

Additional conformance corrections:
- modern `tools/list` excludes a tool with any invalid `x-mcp-header` annotation, including on paginated results;
- validator exceptions fail closed for the affected tool and record the reason;
- mirrored integer values outside JavaScript's safe integer range omit that header without changing the JSON body, matching the TypeScript SDK; the upstream then applies its normal `HeaderMismatch` rejection;
- legacy 2025 initialize/session behavior remains unchanged.

## Release-candidate identity

- Package: `legion-guard 0.2.8`
- Wheel SHA-256: `a91263150701048ad38c64d6359ec7e6e28d417f83a48a9a41186f1922a2bd21`
- Proxy module SHA-256 (source and isolated install): `ea7b7c1ec9f0e8b68981e2abc28602c3aefa62499052d465fb5a02dd32fa99b8`
- Test suite: **17/17 passed**
- Build manifest: `GUARD_0.2.8_RC/RELEASE-MANIFEST.json` in the evidence archive.

This is a local release candidate. It has not been published to PyPI or deployed to third-party clients.

## Interoperability evidence

### Modern public endpoint

Direct TypeScript SDK 2.4.0 and the same client through the built 0.2.8 wheel both:
- negotiated `2026-07-28`;
- listed the same seven tools;
- called read-only `list_protocols`;
- returned the same ten protocol identifiers and identical 4,440-byte result text.

Python MCP SDK 2.3.0 in automatic mode, through the same wheel, also negotiated `2026-07-28` and returned the same protocol catalog and result digest.

The catalog ID digest is `91c7ec5eec172f9f6d77aa894764560d4bfa7f9021f82727f62b3a76aff87bfe`. The result text digest is `fc871e83ee005f71aa4f1711a4cf2c8030ab68346c252385c4bf9756bf5dc77f`.

### Local protocol controls

A local stateless MCP 2026 fixture verified:
- no `Mcp-Param-message` → HTTP 400 / JSON-RPC `-32020`;
- correct `Mcp-Param-message` → HTTP 200 / exact marker;
- `Number.MAX_SAFE_INTEGER` → mirrored and accepted;
- `Number.MAX_SAFE_INTEGER + 1` → header omitted, body preserved, upstream HTTP 400 / `-32020`;
- invalid annotations are excluded from modern `tools/list` page by page.

For the safe-integer case, direct TypeScript SDK 2.4.0 and through Guard 0.2.8 produced the same accepted value and the same upstream rejection.

### Legacy regression

DexPaprika remained on `2025-11-25` in this capture. Python MCP SDK 2.3.0 and TypeScript MCP SDK 2.4.0, both using automatic negotiation through Guard 0.2.8, successfully called read-only `getNetworks`.

Both returned the same 35 unique network IDs and output-schema digest. The current 20-tool definition fingerprint still matched LEGION's signed reference at leaf 53,894:

`90f383c49b2872a041999b6ebd7a24c83ea97397c293c10012a3858f30b844af`

A raw probe of that endpoint's 2026 stateless discovery/list path returned HTTP 400 requesting `Mcp-Session-Id`, while the legacy 2025 initialize flow succeeded. This is an endpoint-specific observed behavior, not a vulnerability finding.

## TLOG and trust boundaries

- DexPaprika tool-definition record signature, pinned root, inclusion, current signed head and RFC 6962 consistency verified.
- Historical OTS anchor for tree size 83,562 checked against Blockstream and mempool.space block data at height 977,549; append-only consistency to current tree size 91,938 verified.
- Local Bitcoin Core full-node proof-of-work validation was not performed.
- TLOG attests to the observed tool definition, not current `getNetworks` response values.
- ProtocolSoup response data is not TLOG-signed.
- No customer impact, payment, willingness to pay, production SLA, or third-party deployment is established.

All external tool calls in this capture were read-only. No model API call, public TLOG append, production mutation, or third-party deployment occurred.

## Reproduction and offline verification

The evidence archive contains the wheel, source, tests, exact loaded MCP client modules and upstream licenses, live reports, TLOG/OTS artifacts, and SHA-256 manifests.

On Linux with Python 3.10+ and `sha256sum`:

```bash
bash verify_bundle.sh
```

This performs checksum verification and portable offline verification without the original MCP virtualenv or Node installation.

## Sources

- [MCP 2026-07-28 Streamable HTTP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/transports/streamable-http.mdx)
- [MCP 2026-07-28 tool specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx)
- [ProtocolSoup MCP endpoint documentation](https://docs.protocolsoup.com/protocols/mcp)
- [LEGION Contract Observatory](https://legion-api.com/tlog/contract-matrix/)
