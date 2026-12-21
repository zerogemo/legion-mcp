# LEGION security assurance — evidence register

**Last updated:** 2026-12-21  
**Repository:** [zerogemo/legion-mcp](https://github.com/zerogemo/legion-mcp)  
**Status:** automated controls proposed in the security-baseline pull request; not active on the default branch until merged and successfully executed.

**OSPS review:** [Level 1 gap analysis](OSPS_BASELINE_L1_GAP_ANALYSIS.md) against the current OpenSSF baseline; Level 1 is not demonstrated and the licensing decision remains unresolved. [Initial MCP threat model](THREAT_MODEL_AGENT_COMMERCE.md) documents the public quote-demo trust boundaries, threats, controls and verification gaps; it is a documentary assessment, not a penetration test.

## Existing, repository-verifiable controls

- The repository contains a security and responsible-disclosure policy in [SECURITY.md](../SECURITY.md).
- Procurement receipt validation has Python and Node.js verifiers, mutation/tamper tests, and CI workflows.
- The official MCP registry publication and public quote demo are checked by a scheduled GitHub Actions workflow.
- Public website and discovery metadata are checked by a separate scheduled workflow.
- The product documentation distinguishes file-integrity hashes from supplier identity, and states that the hosted MCP demo is not a payment processor or supplier-authentication system.

These are scoped controls. They do not establish that the hosted service, its cloud configuration, access controls, or the full release chain have been independently audited.

**Verified repository configuration gap:** GitHub reports the default `main` branch as `protected:false` and `protection.enabled:false`; the repository rulesets endpoint returned no rulesets on 2026-12-21. PR #22 does not alter this setting. Until a ruleset is enabled, CI success does not prevent direct changes to `main`. The exact owner-side configuration steps are documented in [BRANCH_PROTECTION_RUNBOOK.md](BRANCH_PROTECTION_RUNBOOK.md).

**Supply-chain improvements in PR #22:** existing third-party workflow Actions are pinned to full commit SHAs; the local MCP development and runtime package now have separate npm lockfiles with SHA-512 package integrity values; CI installs via `npm ci`; and the MCP Registry publisher archive plus SBOM are checked against the publisher's published SHA-256 values. The MCPB packaging CLI is pinned at `@anthropic-ai/mcpb@2.1.2` with its generated npm v3 lockfile (55 package entries, npm registry HTTPS sources and package integrity hashes); the lock-generation workflow validates it with `npm ci` and commits the artifact to this security branch.

**Commercial distribution hold:** the public [MCP Tool Checker page](https://legion-api.com/mcp-check/) says the command-line scanner, Origin-check and schema-pinning tools are internal-only and cannot be sold or redistributed under the current licence. The connected [Gumroad MCP Security Kit listing](https://gemmo.gumroad.com/l/izbbg) currently sells a package described as including those tools. Until the ZIP's actual contents and applicable licences are reconciled, treat that paid package as **HOLD FOR LICENCE RECONCILIATION**. See the [OSPS Level 1 gap analysis](OSPS_BASELINE_L1_GAP_ANALYSIS.md).

## Automated controls proposed in this change

| Control | Purpose | Evidence expected after merge |
| --- | --- | --- |
| CodeQL, Python and JavaScript/TypeScript | Static analysis for code-level security issues | GitHub code-scanning results and workflow run |
| OpenSSF Scorecard | Automated checks of open-source supply-chain practices | Public Scorecard result, SARIF artifact and code-scanning findings |
| Dependabot for GitHub Actions | Detect and propose updates to workflow action dependencies | Dependency update pull requests |

All newly introduced third-party Actions are pinned to full commit SHAs. Dependabot will monitor the GitHub Actions ecosystem so those pins can be updated through reviewable pull requests.

## Scope and limits

The automated scans cover code and configuration committed to this GitHub repository. They do **not** by themselves test or certify:

- the live `legion-api.com/agent-commerce/mcp` service, its hosting provider, Cloudflare configuration, DNS, authentication, rate limiting, tenant isolation, or operational secrets;
- supplier-data accuracy, business continuity, or payment processing;
- the separately distributed paid offline package unless its exact release artifact and build inputs are included in the verification scope;
- resistance to every prompt-injection, denial-of-service, authorization, privacy, or supply-chain attack.

A clean CodeQL or Scorecard run is useful evidence, not proof that software is vulnerability-free. Scorecard is an automated heuristic assessment, not an independent security certification.

## Certification status

No ISO/IEC 27001:2022 certificate, SOC 2 report, or independent penetration-test report is claimed for LEGION by this document. Certification to ISO/IEC 27001 is issued by an external certification body; ISO itself does not certify organizations. Any future certification claim must identify the certified legal entity, exact scope, standard and edition, certification body, accreditation status, validity period, and certificate reference.

## Release gates before making a security certification claim

1. Confirm private vulnerability reporting is enabled and test the disclosure route without submitting a fabricated vulnerability.
2. Enforce pull-request review and required CI checks on `main`; verify the ruleset is active rather than merely documented.
3. Run and remediate CodeQL and Scorecard findings; preserve dated results and exception rationale.
4. Inventory all production components and dependencies, including the hosted MCP service and paid release artifact.
5. Produce an SBOM for each distributed release and attach verifiable build provenance/attestations where the release process supports it.
6. Commission an independent penetration test of the hosted service and remediate its findings.
7. For ISO/IEC 27001:2022, implement and operate a scoped information-security management system, complete the internal audit and management review, then undergo an accredited external certification audit.

Until those gates are met, describe the project only by the controls and test results that can be independently verified. Do not use words such as “certified”, “guaranteed secure”, or “vulnerability-free”.



## Dated CI evidence — 2026-12-21 (security PR branch only)

All links below are Actions runs for PR branch head 0be06eed912f437b67bea2c2bb89b2d763f1ce25. These results do not prove the same controls are active on main.

| Control / validation | Result | Recorded evidence |
|---|---|---|
| CodeQL, JavaScript/TypeScript and Python | Both language analyses completed successfully | [Run 50796902841](https://github.com/zerogemo/legion-mcp/actions/runs/50796902841) |
| Gitleaks full Git history | PASS; SARIF contains zero unallowlisted results | [Run 50796902653](https://github.com/zerogemo/legion-mcp/actions/runs/50796902653) |
| IndexNow domain-verification exception | HTTPS route returned the exact public verification value; token omitted from logs | Included in [Gitleaks run 50796902653](https://github.com/zerogemo/legion-mcp/actions/runs/50796902653) |
| npm dependency audit | Three lockfile audits reported 0 known vulnerabilities at high-or-critical threshold | [Run 50796902811](https://github.com/zerogemo/legion-mcp/actions/runs/50796902811) |
| Local Purchase Desk MCP | npm ci, tests, no-network check, extension build, exact artifact validate/pack/smoke test passed | [Run 50796902790](https://github.com/zerogemo/legion-mcp/actions/runs/50796902790) |
| MCPB release build | Source tests, pinned CLI install, package validation and smoke test passed; publish step skipped for PR | [Run 50796902757](https://github.com/zerogemo/legion-mcp/actions/runs/50796902757) |
| GitHub Pages build | Build and artifact upload passed; deployment skipped for PR | [Run 50796902736](https://github.com/zerogemo/legion-mcp/actions/runs/50796902736) |
| Product page source validator | Bilingual metadata, Product JSON-LD, €7 offer, links and sitemap validation passed | [Run 50796902671](https://github.com/zerogemo/legion-mcp/actions/runs/50796902671) |
| Procurement receipt contract | Python and Node tamper/malformed-input checks passed | [Run 50796902650](https://github.com/zerogemo/legion-mcp/actions/runs/50796902650) |
| Official MCP registry / public demo | Registry and public quote demo smoke tests passed | [Run 50796902643](https://github.com/zerogemo/legion-mcp/actions/runs/50796902643) |

### Interpretation and remaining limits

- Gitleaks found one string matching the generic API-key detector in the IndexNow monitor. The endpoint was tested over HTTPS and returned the exact value as a public domain-verification file; a path- and rule-specific allowlist was added. This exception does not disable the generic secret detector elsewhere.
- npm audit reported zero known high/critical vulnerabilities for the development lockfile, distributable runtime lockfile and MCPB CLI lockfile. This is registry/advisory coverage at the scan date, not proof that dependencies are free of unknown vulnerabilities.
- CodeQL completed analysis for both languages. Its green workflow status proves analysis and SARIF upload completed; it does not, by itself, prove that the repository's Code Scanning alert list is empty. That list still requires owner review.
- GitHub Pages deploy and the live-site sub-job were intentionally skipped on pull requests. The page source and build passed, but the new pages are not yet published by this PR.
- The PR does not change repository settings. main remains protected:false, rulesets remain empty, and direct pushes are not blocked.
- This is branch-level automation and test evidence. It is not an ISO/IEC 27001 certificate, SOC 2 report, independent penetration test, or warranty.
