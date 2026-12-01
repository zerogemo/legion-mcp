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

LEGION Guard 0.2.8 is a locally built release candidate that corrects a reproduced MCP 2026 Streamable HTTP metadata-forwarding defect in 0.2.7.

- Guard 0.2.7 dropped per-request HTTP metadata; the public modern-only ProtocolSoup endpoint rejected it with JSON-RPC -32020.
- Guard 0.2.8 forwards protocol/method/name metadata and only schema-declared x-mcp-header values.
- Invalid tools are filtered from each modern tools/list page before diagnostics. Missing schemas, validation/builder failures, duplicate names and logging failures cannot re-expose them. Direct calls are refused locally with -32602, even when the audit logger fails.
- Unsafe integer header omission remains effective under audit-log failure and matches TypeScript MCP SDK 2.4.0 semantics.
- The historic mode=block policy also remains locally enforced if audit logging fails; a blocked call is never forwarded.
- **25/25 unit tests passed.**
- The wheel is byte-reproducible with SOURCE_DATE_EPOCH=1796083200.
- The source distribution contains the 25-case conformance suite, passes twine check, and rebuilds the exact byte-identical wheel.
- A clean PEP 517 isolated build with setuptools>=77 produced wheel and sdist; twine checked both and the sdist retained the same 25-case suite.
- Python MCP 2.3.0 and TypeScript MCP 2.4.0 passed against the modern-only public endpoint through the built wheel; both returned the same seven-tool list and read-only result digest.
- Legacy DexPaprika 2025-11-25 operation remains functional through Guard 0.2.8; both SDKs returned the same 35 network IDs and tool-definition digest still matched LEGION's signed reference.
- Claude Code native CLI 2.1.321 started Guard 0.2.8 from the isolated wheel install and returned Connected; its temporary MCP entry was removed afterwards.

Build identity:
- Wheel SHA-256: f6290a250cc558fd4e35d0d7ab49b83c07ec9a5755bf7be39057bbce4286c580
- Source distribution SHA-256: 59d9854885bf2faa4cecc37fecb6c9570fb9be1ff731939215db1f2e50b982f0
- Proxy module SHA-256: 5ad0a76933c61e0bcc568d6184d5ef0ca1d0064982715dfd647f8a584db86b18
- Patch SHA-256: 7e1e6cc02d4bc3d057493ea4b41de5213276d559c13e8d7f0153a4c7ac2fe2a2
- PEP 517 isolated wheel SHA-256: 1ca41584757ddf63d2b6aab45e2e2b7c6c4417dab666d33b1f8ec08f3ce342d4
- PEP 517 isolated sdist SHA-256: b6d394231e0d467f3fce4c0fb4f54e61db9465a206642f9896c7237604865053

TLOG continuity: the 20-tool DexPaprika definition at leaf 53,894 remains a match. Its inclusion in the Bitcoin-anchored tree of size 83,562 and append-only consistency to the current signed tree of size 92,249 were verified. The historical OTS anchor was cross-checked against two public Bitcoin explorers; local full-node proof-of-work validation was not performed.

Evidence archive SHA-256:
90156842c2932f2fc39153cb673a747355fc1109e3fb1c987c15a1f6f406932f

This remains an unpublished local release candidate. No security certification, customer impact, revenue or third-party deployment is claimed. Claude Code's internal MCP library remains unknown.
