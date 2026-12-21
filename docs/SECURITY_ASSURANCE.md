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

**Verified repository configuration gap:** GitHub reports the default `main` branch as `protected:false` and `protection.enabled:false`; the repository rulesets endpoint returned no rulesets on 2026-12-21. PR #22 does not alter this setting. Until a ruleset is enabled, CI success does not prevent direct changes to `main`.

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
