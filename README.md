# LEGION MCP Contract Observatory

Public evidence for selected Model Context Protocol (MCP) input contracts.

**Live matrix:** https://legion-api.com/tlog/contract-matrix/  
**Offline evidence kit:** https://legion-api.com/contract-matrix-kit-20261126-v4.tar.gz  
**Transparency log:** https://legion-api.com/tlog/

## Current snapshot

Observed on 2026-11-26. Five tool-level checks across four publisher endpoints. All five tested tools returned **CONFORMS** for the schema rules tested.

| Publisher | Tool | Required input | additionalProperties | Result |
|---|---|---|---|---|
| Outdoors | `search` | `query` | absent (open by default) | CONFORMS |
| Edgepedia | `search` | `query` | absent (open by default) | CONFORMS |
| EOSL | `search_models` | `query` | absent (open by default) | CONFORMS |
| Total CMS | `search` | `query` | `false` | CONFORMS |
| Total CMS | `fetch` | `id` | `false` | CONFORMS |

A CONFORMS result means only that the tested required-field and extra-property rules behaved as declared during this observation. It is not a security certification, penetration test, uptime guarantee, or assessment of prompt injection, authorization, privacy, data retention, or untested tools.

## Method

For each selected tool:

1. Review publisher documentation for public, free, no-auth and read-only operation. A self-declared `readOnlyHint` is not sufficient by itself.
2. Compare the live MCP `tools/list` fingerprint with the selected historical schema in the signed LEGION transparency log. Abort if the full tool-list or selected tool schema differs.
3. Send one nominal warm-up call and exclude it from scoring.
4. Alternate two missing-required tests, two unknown-extra tests and four nominal controls, at a minimum of one second between HTTP POST requests.
5. Persist SHA-256 request/response digests rather than response bodies.
6. Sign the final report using a dedicated Ed25519 `probe` subkey endorsed by the pinned LEGION root.

The current report is Ed25519-signed and its TLOG record signatures and Merkle inclusion proofs verify offline. **It is not Bitcoin-anchored.** No Bitcoin timestamp claim is made.

## Independent verification

The live matrix page links to:
- the signed JSON report;
- the root-pinned public keyring and signed tree head;
- the exact target manifest;
- a standalone Python verifier and its RFC 8785 JCS implementation;
- SHA-256 checksums.

Start at the live matrix page and follow its README. Independently compare the first public key's 32-byte raw public-key SHA-256 with the LEGION root pin displayed on the TLOG page and in the public LEGION dataset README.

Root SHA-256:

`a7c6a35b1c2c81d589a30c2ad628679bdea9da4139d49aa3c42cdde6e1c65036`

Probe subkey ID:

`k1:11ec7bbf99a487313402ebe8ea2cd64d`

Probe subkey public-key SHA-256:

`11ec7bbf99a487313402ebe8ea2cd64dbdb8da9bfdbc66d6cbd122293b4b1c39`

Canonical report SHA-256:

`255f6578b787abc335e5766ab83c48d3cea172c9aa03a1188999b2b6f01c367c`

## Verdict vocabulary

- **CONFORMS** — tested schema rules were enforced.
- **DEVIATION** — a required field was omitted or a forbidden extra property was accepted.
- **STRICTER_THAN_SCHEMA** — the server rejected a property the schema permits.
- **INCONCLUSIVE** — the controls or error evidence did not support a reliable verdict.
- **NOT_TESTED / STALE_SCHEMA** — excluded, untested, or live schema differs from the signed snapshot.

A material adverse finding will not be publicly escalated without a 72-hour publisher right-of-reply window. Corrections can be filed through the repository's publisher-correction issue template.

## Product direction

The matrix is the public data layer of a wider MCP dependency observatory: signed schema history, runtime contract checks, publisher drift feeds, integrator dependency views, and machine-readable change alerts. Paid work is scoped as evidence reports and dependency maps; it is not a certification.

## Publisher documentation used for this snapshot

- [Outdoors public MCP documentation](https://theoutdoorsapp.com/ai)
- [Edgepedia developer documentation](https://www.edgepedia.org/developers)
- [EOSL MCP endpoint](https://eosl.ai/mcp)
- [Total CMS public read-only MCP policy](https://totalcms.co/privacy)

For the complete evidence and limitations, use the [live matrix](https://legion-api.com/tlog/contract-matrix/).


## Runtime transport compatibility — 2026-12-01

The observatory records a live MCP 2026 transport defect and the correction in a local LEGION Guard 0.2.8 release candidate.

- Guard 0.2.7 lost per-request HTTP routing metadata; a public modern-only MCP endpoint rejected it with `-32020`.
- Guard 0.2.8 forwards protocol/method/name metadata and schema-declared `x-mcp-header` values.
- Invalid `x-mcp-header` tools are hidden from modern `tools/list`, including paginated lists. The refusal state is set before each page is forwarded, so a guessed call between page 1 and page 2 is refused with `-32602`.
- Valid tools receive parameter-header maps as soon as their own page is observed.
- Validator and header-map construction exceptions fail closed, including on the final page.
- Unsafe integer/integer-valued float header mirroring matches TypeScript SDK 2.4.0.
- **20/20 unit tests passed.**
- Python MCP 2.3.0 and TypeScript MCP 2.4.0 passed against a modern-only public endpoint through the built wheel; their tool lists and read-only result digests matched.
- Legacy DexPaprika 2025-11-25 operation remains functional through Guard 0.2.8; both SDKs returned the same 35 network IDs and the live tool-definition digest still matched LEGION's signed reference.
- A hash-gated source patch from the exact Guard 0.2.7 baseline is supplied and replayed by the portable verifier.

Guard 0.2.8 remains an unpublished local release candidate; no customer impact, revenue, certification or third-party deployment is claimed.

Evidence archive SHA-256:
`bd090da74c913498007a552a4c5c9cce5c0346d3062f93f7ec938a4b99ea2534`


### Native Claude Code verification

Claude Code 2.1.321 launched the local server-everything MCP process through the built 0.2.8 isolated wheel. The child process attested its loaded Guard version and proxy hash, and `claude mcp list` returned Connected. The temporary project-local MCP entry was removed afterward. No model/API call or production configuration change was made.

This native CLI PASS covers the local server-everything process. DexPaprika's live compatibility remains verified through the Python and TypeScript MCP SDK canaries; the native CLI attempt against DexPaprika timed out during tool discovery and is not claimed as a PASS.
