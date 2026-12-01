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
- modern `tools/list` excludes invalid `x-mcp-header` definitions on each page, before diagnostics or audit output;
- exclusion state is recorded before the page is returned, so a guessed direct call between pages is refused;
- a later duplicate name with a valid schema cannot revive a name rejected on an earlier page;
- valid first-page tools receive their header maps immediately;
- missing/non-object input schemas, validation errors and header-map construction errors fail closed;
- stderr and audit-log failures cannot re-expose an invalid tool;
- direct calls to excluded tools return local JSON-RPC `-32602`;
- direct refusal remains local even if audit logging fails;
- unsafe-integer header omission still occurs if audit logging fails;
- integer and integer-valued floating-point values outside JavaScript's safe integer range omit only the mirrored header; the JSON body is unchanged and the upstream applies its normal `HeaderMismatch` rejection;
- legacy 2025 initialize/session behavior remains unchanged.

## Release-candidate identity

- Package: `legion-guard 0.2.8`
- Wheel SHA-256: `03c3009a75bf1a4e7989f3562c853fb56658913bd4fa84a9655c524ad9d483fc`
- Source distribution SHA-256: `cd5cb4a2d81cfbf7326798d2e0c66b38ff08bc1ab7610900cf3df6c9e7c998c9`
- Source distribution size: 68,552 bytes
- Proxy module SHA-256 (source and isolated install): `ab96c0c043f26c64e6fbdc793008849856e246e073cbe9ea696bc29cb54d6021`
- Test suite: **24/24 passed**
- Patch SHA-256: `37267c3e57f17b7dc8ebcc8bfdf3efc9b0bcab95842dd092b79bde819a376c91`
- Hash-gated patch script SHA-256: `1b71e4d82a34a103a1269d692d9dee954fb5346f3c2ca437c3e8b57158dc4cff`
- Baseline proxy SHA-256: `c0ea449e8242dd2217a1c0f184cbad5009a404f121c61156e66b85b2e8ac0034`
- Reproducible wheel build: two independent wheels with `SOURCE_DATE_EPOCH=1796083200`, setuptools 80.9.0, byte-identical SHA-256 `03c3009a75bf1a4e7989f3562c853fb56658913bd4fa84a9655c524ad9d483fc`.
- Both formats pass `twine check`. The sdist contains `tests/test_modern_http_metadata.py`; a clean wheel built from that sdist is byte-identical to the source-built wheel.
- Patch application was replayed from the exact 0.2.7 baseline and reconstructed the exact 0.2.8 proxy source hash.

This is a local release candidate. It has not been published to PyPI or deployed to third-party clients.

## Interoperability evidence

### Modern public endpoint

Direct TypeScript SDK 2.4.0 and the same client through the built 0.2.8 wheel both:
- negotiated `2026-07-28`;
- listed the same seven tools;
- called read-only `list_protocols`;
- returned the same ten protocol identifiers and identical 4,440-byte result text.

Python MCP SDK 2.3.0 in automatic mode, through the same wheel, also negotiated `2026-07-28` and returned the same protocol catalog and result digest.

Catalog ID digest: `91c7ec5eec172f9f6d77aa894764560d4bfa7f9021f82727f62b3a76aff87bfe`. Result text digest: `fc871e83ee005f71aa4f1711a4cf2c8030ab68346c252385c4bf9756bf5dc77f`.

### Local protocol controls

A local stateless MCP 2026 fixture verified:
- no `Mcp-Param-message` → HTTP 400 / JSON-RPC `-32020`;
- correct `Mcp-Param-message` → HTTP 200 / exact marker;
- `Number.MAX_SAFE_INTEGER` → mirrored and accepted;
- `Number.MAX_SAFE_INTEGER + 1` → header omitted, body preserved, upstream HTTP 400 / `-32020`;
- invalid annotations are excluded from modern `tools/list` page by page;
- a manually guessed call between list pages is refused locally with `-32602`;
- a later valid duplicate name does not reactivate an invalid earlier entry;
- missing schema, validator exception, header-map builder exception and diagnostic-write failures do not expose an invalid tool;
- direct refusal survives simultaneous audit and stderr failure;
- unsafe-integer header omission survives audit and stderr failure;
- integer-valued floating-point inputs outside the safe range omit their mirror header.

### Legacy regression

DexPaprika remained on `2025-11-25` in this capture. Python MCP SDK 2.3.0 and TypeScript MCP SDK 2.4.0, both using automatic negotiation through Guard 0.2.8, successfully called read-only `getNetworks`.

Both returned the same 35 unique network IDs and output-schema digest. The current 20-tool definition fingerprint still matched LEGION's signed reference at leaf 53,894:

`90f383c49b2872a041999b6ebd7a24c83ea97397c293c10012a3858f30b844af`

A raw probe of that endpoint's 2026 stateless discovery/list path returned HTTP 400 requesting `Mcp-Session-Id`, while the legacy 2025 initialize flow succeeded. This is an endpoint-specific observed behavior, not a vulnerability finding.

### Claude Code native CLI smoke test

Claude Code 2.1.321 started Guard 0.2.8 using a temporary project-local MCP entry. Its native MCP list returned `Connected`; the child process attested the exact isolated install path and current proxy SHA-256. The temporary entry was removed after the test, production configuration was unchanged, and no model API call was made.

This establishes that the native CLI can start this configured MCP server through the tested Guard build. It does **not** identify Claude Code's internal MCP client library or assert that an internal tool call was made by that client.

## Source patch and reproduction

This PR includes:
- `runtime-compatibility/legion-guard-0.2.7-to-0.2.8.patch`: unified diff against the exact 0.2.7 `proxy.py` baseline;
- `runtime-compatibility/PATCH_REPRODUCTION.sh`: a hash-gated script that reads expected baseline/target hashes from the release manifest, checks the baseline SHA-256, runs `patch --dry-run`, applies the patch and verifies the exact target hash.

The evidence bundle also includes both baseline and target source. Its portable offline verifier reapplies the patch from the included baseline and compares the reconstructed file byte-for-byte with the release candidate.

## TLOG and trust boundaries

- DexPaprika tool-definition record signature, pinned root, inclusion, current signed head and RFC 6962 consistency verified.
- Historical OTS anchor for tree size 83,562 checked against Blockstream and mempool.space block data at height 977,549; append-only consistency to current signed tree size **92,249** verified.
- Local Bitcoin Core full-node proof-of-work validation was not performed.
- TLOG attests to the observed tool definition, not current `getNetworks` response values.
- ProtocolSoup response data is not TLOG-signed.
- No customer impact, payment, willingness to pay, production SLA, or third-party deployment is established.

All external tool calls in this capture were read-only. No model API call, public TLOG append, production mutation, or third-party deployment occurred.

## Reproduction and offline verification

The evidence archive contains the wheel, source distribution, source, tests, exact loaded MCP client modules and upstream licenses, source patch, 0.2.7 baseline, live reports, TLOG/OTS artifacts, native CLI attestation and SHA-256 manifests.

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
