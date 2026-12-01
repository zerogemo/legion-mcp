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
- a direct modern `tools/call` for a tool excluded from `tools/list` is refused locally with `-32602`, without reaching the upstream;
- integer and integer-valued floating-point values outside JavaScript's safe integer range omit only the mirrored header; the JSON body is unchanged and the upstream applies its normal `HeaderMismatch` rejection;
- legacy 2025 initialize/session behavior remains unchanged.

## Release-candidate identity

- Package: `legion-guard 0.2.8`
- Wheel SHA-256: `de16b31aed025327c1f9ee8c0307878111d36c6399fea89627a746aeb645f785`
- Proxy module SHA-256 (source and isolated install): `8a27c3e5f9a3ea1304672e35214a6749838945330ffd9ad15ee30040bf98ad8c`
- Test suite: **19/19 passed**
- Patch from the exact 0.2.7 proxy source: `7a8ff5d4390f1755b78e240cfedde28613d1dfd4127abab3a26136bb0802a935`
- Baseline proxy SHA-256: `c0ea449e8242dd2217a1c0f184cbad5009a404f121c61156e66b85b2e8ac0034`
- Patch application was replayed from the baseline and reconstructed the exact 0.2.8 proxy SHA-256.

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
- invalid annotations are excluded from modern `tools/list` page by page;
- manually invoking a hidden invalid tool is refused locally with `-32602`;
- integer-valued floating-point values outside the safe range omit their mirror header.

For the safe-integer case, direct TypeScript SDK 2.4.0 and through Guard 0.2.8 produced the same accepted value and the same upstream rejection.

### Legacy regression

DexPaprika remained on `2025-11-25` in this capture. Python MCP SDK 2.3.0 and TypeScript MCP SDK 2.4.0, both using automatic negotiation through Guard 0.2.8, successfully called read-only `getNetworks`.

Both returned the same 35 unique network IDs and output-schema digest. The current 20-tool definition fingerprint still matched LEGION's signed reference at leaf 53,894:

`90f383c49b2872a041999b6ebd7a24c83ea97397c293c10012a3858f30b844af`

A raw probe of that endpoint's 2026 stateless discovery/list path returned HTTP 400 requesting `Mcp-Session-Id`, while the legacy 2025 initialize flow succeeded. This is an endpoint-specific observed behavior, not a vulnerability finding.

## Source patch and reproduction

This PR includes:
- `runtime-compatibility/legion-guard-0.2.7-to-0.2.8.patch`: unified diff against the exact 0.2.7 `proxy.py` baseline;
- `runtime-compatibility/PATCH_REPRODUCTION.sh`: a hash-gated script that checks the baseline SHA-256, runs `patch --dry-run`, applies the patch and verifies the exact target hash.

The evidence bundle also includes both baseline and target source. Its portable offline verifier reapplies the patch from the included baseline and compares the reconstructed file byte-for-byte with the release candidate.

## TLOG and trust boundaries

- DexPaprika tool-definition record signature, pinned root, inclusion, current signed head and RFC 6962 consistency verified.
- Historical OTS anchor for tree size 83,562 checked against Blockstream and mempool.space block data at height 977,549; append-only consistency to current tree size 91,938 verified.
- Local Bitcoin Core full-node proof-of-work validation was not performed.
- TLOG attests to the observed tool definition, not current `getNetworks` response values.
- ProtocolSoup response data is not TLOG-signed.
- No customer impact, payment, willingness to pay, production SLA, or third-party deployment is established.

All external tool calls in this capture were read-only. No model API call, public TLOG append, production mutation, or third-party deployment occurred.

## Reproduction and offline verification

The evidence archive contains the wheel, source, tests, exact loaded MCP client modules and upstream licenses, source patch, 0.2.7 baseline, live reports, TLOG/OTS artifacts, and SHA-256 manifests.

On Linux with Python 3.10+, `sha256sum` and the standard `patch` utility:

```bash
bash verify_bundle.sh
```

This performs checksum verification, reapplies the source patch from the bundled baseline, and runs portable offline verification without the original MCP virtualenv or Node installation.

## Sources

- [MCP 2026-07-28 Streamable HTTP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/transports/streamable-http.mdx)
- [MCP 2026-07-28 tool specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx)
- [ProtocolSoup MCP endpoint documentation](https://docs.protocolsoup.com/protocols/mcp)
- [LEGION Contract Observatory](https://legion-api.com/tlog/contract-matrix/)
