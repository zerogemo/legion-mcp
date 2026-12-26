# LEGION Agent Commerce — initial threat model

**Assessment date:** 2026-12-21  
**Scope:** public remote MCP server and public procurement quote demo, based on repository documentation and the published server manifest.  
**Assessment method:** documentary threat assessment. No intrusive tests, authenticated tests, exploit attempts, production configuration changes, or live-service penetration tests were performed.  
**Status:** preliminary; several critical implementation and hosting details remain unverified.

## 1. System and assets

The repository's `server.json` publishes `io.github.zerogemo/legion-agent-commerce@1.0.1` as a remote Streamable HTTP server at:

`https://legion-api.com/agent-commerce/mcp`

The product documentation identifies these tools:

- `list_offers`
- `get_purchase_link`
- `preview_delivery_promotion`
- `promotion_evidence`
- `compare_supplier_quotes`

The public demo accepts a structured quote request and returns a structured comparison. Its documentation says it does not authenticate suppliers, approve orders, place purchase orders, execute payments, convert currencies, or calculate tax/duty. The purchase-link tool routes the buyer to Payhip hosted checkout; machine payment is disabled in the documented offer flow.

The paid Procurement Quote Evidence batch package is described as a local CLI that processes up to 100 lines and up to 15 offers per line, writes JSON receipts, and verifies/recalculates a receipt against a trusted copy of the original request.

### Security-relevant assets

1. Integrity of quote calculations, input rows, exclusions and machine-readable receipts.
2. Confidentiality of supplier quotations, item demand, pricing, delivery and destination data.
3. Integrity of the public MCP tool catalog, schemas and purchase-link destinations.
4. Availability of the remote MCP endpoint and its public demo.
5. Integrity of product ZIPs, release source, dependency manifests and checksums.
6. Buyer trust: no false claims that supplier identity, quote origin, approvals or payments are verified.

## 2. Trust boundaries and data flow

1. **Buyer / AI host boundary:** the user and AI client supply the quote request. All supplied fields and supplier-originated text are untrusted.
2. **Internet / hosted MCP boundary:** MCP requests are sent to the public Streamable HTTP endpoint. The server manifest identifies the URL but does not document authentication, rate limiting, data retention, or tenant isolation. Their absence from the manifest is not proof that the live service lacks them; each requires verification.
3. **MCP tool-output boundary:** structured tool results return to the AI host. Tool output and supplier text must remain data, never privileged instructions.
4. **Checkout boundary:** `get_purchase_link` returns a Payhip hosted checkout URL. The public demo documentation says machine payment is disabled and the person completes checkout with Payhip.
5. **Offline buyer boundary:** the batch CLI and verifier run on the buyer's machine after download. The buyer remains responsible for protecting source quotes, original requests, local output files and backups.

## 3. Threat register

| ID | Threat scenario | Impact | Existing evidence / control | Status and required verification |
|---|---|---|---|---|
| T-01 | Malicious or malformed supplier quote values cause incorrect ranking, overflow, or misleading totals. | Wrong purchase decision or financial loss. | Public JSON Schema constrains quantities, currencies, identifiers and row counts; code documents explicit exclusions and independent receipt recalculation. | PARTIAL. Review arithmetic boundaries, all parser paths, decimal/minor-unit handling, and fuzz/property tests in source. |
| T-02 | Prompt injection is embedded in tool descriptions or supplier data and influences the agent. | Unauthorized downstream tool calls or disclosure. | The browser checker flags known patterns and hidden Unicode; its own page expressly says it is heuristic and can miss paraphrases. | NOT MITIGATED. Ensure clients treat tool descriptions and results as untrusted; enforce tool authorization in host/server code. Do not equate pattern scanning with safety. |
| T-03 | Public quote requests expose confidential supplier prices or business data to the hosted service. | Commercial confidentiality breach. | Product docs instruct users to use fictional or approved non-sensitive data in the public demo; confidential comparisons are directed to local tooling. | PARTIAL. Confirm server request logging, retention, backups, subprocess output, monitoring and any processor access. Publish precise data-handling terms. |
| T-04 | Unauthorized clients exhaust or abuse the public endpoint. | Outage, unexpected operating costs, degraded service. | The service is publicly discoverable through its MCP manifest and docs. | UNKNOWN. Verify request/body limits, per-IP or per-client throttling, timeouts, concurrency caps, abuse monitoring and an operator kill switch. |
| T-05 | A tool definition or remote server changes after a client has approved it. | Rug-pull, privilege or behaviour drift. | Repo contains daily registry/demo checks; a separate internal schema pinning utility is described on the website. | PARTIAL. Verify the live deployment is bound to the reviewed commit/artifact; publish and compare the complete tools/list digest; alert clients on changes. |
| T-06 | `get_purchase_link` returns a substituted or malicious checkout destination. | Phishing, payment diversion, buyer loss. | The public demo smoke test checks the procurement offer ID, amount, Payhip URL, hosted-checkout status and machine-payment flag against expected values. | PARTIAL. Enforce an explicit server-side domain/route allowlist; keep a test on every release and monitor the live catalog. |
| T-07 | Compromised dependencies, build actions or release artifacts alter the distributed CLI or server. | Code execution, data theft or tampered receipts. | PR #22 adds CodeQL, Scorecard and Dependabot; workflow Actions are SHA-pinned; development/runtime npm lockfiles and the MCPB toolchain lockfile are committed; three npm audits reported zero known high/critical advisories; exact MCPB package smoke test passed; publisher archive and SBOM are digest-verified. | PARTIAL. Review CodeQL alerts; merge and verify public Scorecard output; create an SBOM/provenance for LEGION release assets; assess unknown vulnerabilities and audit the hosted server dependency inventory. |
| T-08 | Credentials or private keys are committed or leaked through logs/build output. | Account takeover, forged evidence, data access. | `SECURITY.md` warns against putting credentials in public issues. | NOT VERIFIED. Run a current and historical secret scan; review GitHub secrets, deployments, CI logs and rotation history. |
| T-09 | TLS, Origin, authentication or authorization controls are incomplete. | Request interception, cross-origin abuse, unauthorized access. | The manifest uses an HTTPS URL. The website describes a local Origin-check tool, but labels the CLI toolset internal-only. | UNKNOWN. Test live TLS and headers; verify Origin handling, authentication, audience/scopes, authorization, CORS and loopback/network binding at the actual deployment. |
| T-10 | Buyer treats JSON SHA-256 as proof of supplier identity or source authenticity. | Fraudulent or unauthenticated supplier evidence is accepted. | Product docs explicitly say SHA-256 checks file integrity, not supplier identity; the receipt is not a supplier signature or purchase order. | DOCUMENTED LIMIT. Preserve this distinction in UI, API and marketing. Add authenticated source evidence only as a separate, independently verified feature. |
| T-11 | Public MCP output or descriptions are interpreted as authorization for an autonomous purchase. | Unauthorized purchase or financial side effect. | Documentation says the server does not approve orders or execute payments; hosted checkout is human-completed. | PARTIAL. Verify implementation contains no hidden write/payment paths, and clients retain explicit human approval. |

## 4. Security properties that must not be claimed yet

This assessment does not establish:

- authentication, authorization, tenant isolation or private-data retention properties of the live endpoint;
- security of Cloudflare, DNS, origin server, network firewall or host hardening;
- full OWASP MCP Top 10 coverage;
- absence of vulnerabilities or malicious dependencies;
- supplier authenticity, quote provenance or legal validity;
- ISO/IEC 27001, SOC 2, PCI DSS or any independent certification;
- a successful independent penetration test.

## 5. Required verification plan

**Confirmed repository control gap:** GitHub reports the default `main` branch as `protected:false` and `protection.enabled:false`; the repository rulesets endpoint returned an empty list on 2026-12-21. The branch-protection detail endpoint itself was unavailable to this integration. PR #22 adds test/scanning workflows but does not change repository settings. Direct pushes therefore are not currently blocked by a branch protection rule.

### P0 — before broad public promotion or higher-risk data
1. Inspect the deployed service's authentication, authorization, Origin, rate-limiting and body-size controls.
2. Verify logs and telemetry do not retain quote data, tokens, or sensitive customer content beyond the documented policy.
3. Confirm purchase-link allowlisting and server-side validation.
4. Review CodeQL findings and complete a historical secret scan; rotate any valid exposed credentials.
5. Reconcile the MCP Security Kit's actual ZIP contents and licence against the public statement that the three CLI tools are internal-only and not for sale/redistribution.

### P1 — before a security-assurance claim
1. Produce an SBOM for each server and product release.
2. Bind releases to a reviewed commit using signed provenance and verifiable artifact hashes.
3. Add dependency and static-analysis policies that block release on unresolved high-severity findings, with documented exceptions.
4. Commission an independent penetration test of the live MCP service and address findings.
5. Establish a vulnerability disclosure channel with a named accountable security contact and a response SLA.

### P2 — higher maturity
1. Implement documented threat-model review for every material interface or trust-boundary change.
2. Add adversarial/fuzz tests for quote normalization, JSON parsing, schema validation, and receipt verification.
3. Implement monitored drift alerts for the live MCP tools/list contract.
4. Configure enforced branch protection, required reviews, least-privilege GitHub Actions permissions and MFA for all sensitive accounts.

## 6. References

- [LEGION Agent Commerce server manifest](../server.json)
- [Procurement Quote Evidence product guide](../products/procurement-quote-evidence/README.md)
- [Public demo smoke-test client](../products/procurement-quote-evidence/try-public-demo.py)
- [Receipt JSON Schema](../schemas/procurement-batch-receipt.schema.json)
- [LEGION responsible disclosure policy](../SECURITY.md)
- [OWASP MCP Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html)

## 7. Verification evidence

On PR branch head 0be06eed912f437b67bea2c2bb89b2d763f1ce25, CodeQL for Python/JavaScript, Gitleaks full-history scan, three npm dependency audits, local MCP package tests, MCPB build/smoke test, GitHub Pages build/source validation, receipt contract tests and official MCP registry/demo smoke checks completed successfully. Gitleaks SARIF contained zero unallowlisted results; the single path/rule-specific allowlist is for the public IndexNow domain-verification token and is gated by a successful HTTPS fetch.

The CodeQL workflow completed, but its alert list has not been independently reviewed; completion is not the same as zero findings. PR deployment and live-site checks were skipped by design. Repository main remains unprotected, with no rulesets.

## 8. Conclusion

The documented architecture deliberately separates a public one-item demo from local confidential batch processing and keeps purchase approval/payment outside the MCP server. That is a useful boundary. The principal unresolved risks are the actual hosted-service security controls, the treatment of untrusted data and tool output, release/dependency integrity, and licence/distribution consistency.

This is a documentary threat model, not proof that the controls are implemented. The next assurance milestone is evidence-backed verification of the deployed endpoint and release chain, followed by independent testing.
