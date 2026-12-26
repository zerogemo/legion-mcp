# OSPS Baseline Level 1 — gap analysis

**Baseline edition reviewed:** OpenSSF OSPS Baseline v2026.08.28  
**Repository assessed:** `zerogemo/legion-mcp`  
**Assessment date:** 2026-12-21  
**Assessment type:** desk review of selected public repository files and metadata; not an audit, certification, or claim of compliance.

Official checklist: https://baseline.openssf.org/versions/2026-08-28-checklist.md

## Executive result

**Level 1 is not demonstrated.** The most decisive known blocker is licensing: the repository's standard `LICENSE`, `COPYING`, `LICENSES/`, and `LICENSE/` paths were not available during this review. OSPS-LE-02.01 through OSPS-LE-03.02 require an OSI Open Source Definition / FSF Free Software Definition license for both source code and released software assets, recorded in standard locations. No license has been selected or added by this assessment.

A separate distribution mismatch also requires owner review: the public [MCP Tool Checker page](https://legion-api.com/mcp-check/) states that its command-line scanner, Origin-check and schema-pinning tools are internal-only and cannot be sold or redistributed under the current licence. The connected Gumroad listing for [MCP Security Kit](https://gemmo.gumroad.com/l/izbbg) is nevertheless published at €29 and describes those same three tools as included. This assessment cannot determine which licence governs the ZIP without inspecting its exact contents and licence file. Treat the paid distribution as **HOLD FOR LICENCE RECONCILIATION**; do not make a claim that the files are licensed for sale until reconciled.

Repository MFA, collaborator permissions and secret-scanning configuration remain **NOT VERIFIED**. GitHub's branch metadata endpoint was readable: on 2026-12-21, `main` returned `protected: false` and `protection.enabled: false`; the repository rulesets endpoint returned an empty list. The branch-protection detail endpoint itself returned 403 to this integration, so no additional required-review/check settings were inspected.

## Level 1 control register

| Control | Status | Evidence / next required proof |
|---|---|---|
| OSPS-AC-01.01 MFA for sensitive repository access | NOT VERIFIED | Must be confirmed in the GitHub account / organization security settings for all principals with sensitive access. |
| OSPS-AC-02.01 collaborator permission assignment | NOT VERIFIED | Inspect repository collaborator invitation and default-permission settings. |
| OSPS-AC-03.01 block direct commits to primary branch | **MISSING — VERIFIED** | `GET /repos/zerogemo/legion-mcp/branches/main` on 2026-12-21 returned `protected:false`, `protection.enabled:false`, and required status checks enforcement `off`. Configure a ruleset or branch protection that requires pull requests and CI. |
| OSPS-AC-03.02 protect primary branch deletion | **MISSING — VERIFIED** | `main` is unprotected and the repository rulesets list is empty. Configure explicit branch-deletion protection and verify it through GitHub settings/API. |
| OSPS-BR-01.01 sanitize untrusted CI metadata | NEEDS REVIEW | Review every workflow expression, artifact name, branch/ref input and shell interpolation. |
| OSPS-BR-01.03 isolate untrusted snapshots from privileged credentials | NEEDS REVIEW | Audit all PR, `workflow_run`, release and deployment workflows for token and secret exposure. |
| OSPS-BR-03.01 official project URLs use encrypted channels | PARTIAL | The reviewed root and product README links use HTTPS; all external project channels still need a crawl/check. |
| OSPS-BR-03.02 distribution channels resist MITM | PARTIAL | GitHub Releases and Payhip links are HTTPS; verify every distributed artifact and release hash/signature path. |
| OSPS-BR-07.01 prevent unencrypted secrets entering version control | AUTOMATED SCAN PASS ON PR BRANCH | Gitleaks v8.30.1 scanned full Git history on 2026-12-21. Its SARIF contained zero unallowlisted findings; one exact IndexNow domain-verification token is path/rule-allowlisted after a successful HTTPS publication check. This does not replace review of confirmed credentials or account-side secret storage. [Run 50796902653](https://github.com/zerogemo/legion-mcp/actions/runs/50796902653). |
| OSPS-DO-01.01 guides for released functionality | PARTIAL | Root README links to product guides and client guides; check every released component against its actual functionality. |
| OSPS-DO-02.01 defect-reporting guide | PROPOSED IN PR #22 | [CONTRIBUTING.md](../CONTRIBUTING.md) documents the GitHub Issues route and required sanitized reproduction details; re-check after merge. |
| OSPS-GV-02.01 public discussion mechanism | PARTIAL | Public GitHub repository and pull request are visible; confirm Issues are enabled and provide the issue URL in the contribution guide. |
| OSPS-GV-03.01 contribution process | PROPOSED IN PR #22 | [CONTRIBUTING.md](../CONTRIBUTING.md) describes branch/PR workflow, tests, and licence caution; re-check after merge. |
| OSPS-LE-02.01 source code license is FLOSS | BLOCKED | No license choice or evidence. The repository owner must choose and authorize the license. |
| OSPS-LE-02.02 released software asset license is FLOSS | BLOCKED | No evidence that distributed source/assets are licensed under a FLOSS license. Must be reconciled with commercial product ZIPs. |
| OSPS-LE-03.01 source license in standard location | BLOCKED | No `LICENSE`, `COPYING`, `LICENSES/` or `LICENSE/` path was available in the read-only check. |
| OSPS-LE-03.02 asset license alongside release assets | BLOCKED | Inspect each release package and add the applicable license only after an authorized licensing decision. |
| OSPS-QA-01.01 public source repository | EVIDENCE FOUND | `https://github.com/zerogemo/legion-mcp` is publicly readable. |
| OSPS-QA-01.02 public change history | EVIDENCE FOUND | GitHub commit history records authors, changes and timestamps. |
| OSPS-QA-02.01 direct dependency list | **PARTIAL — CI PASS ON PR BRANCH** | The local MCP dev/runtime and MCPB CLI have npm v3 lockfiles. Three `npm audit --audit-level=high` checks reported zero known high/critical vulnerabilities on 2026-12-21. Python scripts inspected use only the standard library. The hosted service and external operational components still need a full dependency inventory. [Run 50796902811](https://github.com/zerogemo/legion-mcp/actions/runs/50796902811). |
| OSPS-QA-04.01 document all project codebases | MISSING | Establish the exact project boundary and list all repositories/services that form part of LEGION MCP. |
| OSPS-QA-05.01 no generated executables in source control | NOT VERIFIED | Requires a complete repository tree and artifact review. |
| OSPS-QA-05.02 no unreviewable binary artifacts in source control | NOT VERIFIED | Requires a full binary inventory and justification for retained binaries. |
| OSPS-VM-02.01 publish security contacts | NOT VERIFIED | `SECURITY.md` exists, but an explicit accountable security contact and tested private disclosure route must be confirmed. |

## Baseline controls added in PR #22

The branch `security/automated-assurance-baseline-2026-12-21` proposes:

- CodeQL analysis for Python and JavaScript/TypeScript with the security-extended query suite.
- OpenSSF Scorecard with full-SHA-pinned GitHub Actions, SARIF output and result publication.
- Dependabot updates for GitHub Actions.
- A public evidence register that separates repository scan results from live-service assessment and independent certification.

These controls are **proposed**, not active on `main`, until the pull request is merged. CodeQL run #18 and the local MCP package checks are being validated on the PR branch; an earlier CodeQL PR run passed for Python and JavaScript/TypeScript. Scorecard publishes only from `main`, so its initial public result still requires merge. CodeQL/Scorecard findings must be triaged and remediated before making any passing-control statement. Existing workflow Actions are pinned to full commit SHAs in the PR branch; the release workflow now validates the MCP publisher archive and SBOM against published SHA-256 digests.

## Decision and evidence gates

1. Decide whether this repository and the released assets are intended to be FLOSS. If not, this project cannot claim OSPS Baseline Level 1 as scoped; create a separately scoped, genuinely open-source component instead of misrepresenting the proprietary product.
2. Select and authorize the actual license for code and distributed assets. Do not copy a license into the repository without that decision.
3. Verify MFA, collaborator permissions, branch rules, branch-deletion protection and private vulnerability reporting in GitHub settings.
4. Complete workflow trust-boundary review and a secret scan covering repository history.
5. Document defect reporting, contribution policy, project codebase inventory and direct dependencies.
6. Merge the security workflow PR only after its pull-request checks pass; then retain dated CodeQL and Scorecard output and remediate findings.
7. For Level 2, add the documented security assessment, SBOM, signed release-manifest evidence, dependency policy and private vulnerability disclosure procedure.
8. For Level 3, add required independent human review and enforced security/dependency gates; self-declared policy text is not enough.

## Important terminology

The OSPS Baseline is a control checklist, not a third-party security certificate. The OpenSSF Best Practices Badge is a free voluntary self-certification for FLOSS projects, not an ISO/IEC 27001 certificate, SOC 2 report, independent penetration test, or warranty of security. Do not present an unverified checklist as a certification.


## PR branch validation — 2026-12-21

On branch head 0be06eed912f437b67bea2c2bb89b2d763f1ce25:
- CodeQL analysis completed for Python and JavaScript/TypeScript.
- Full-history Gitleaks scan completed with zero unallowlisted results after the exact public IndexNow exception.
- Three npm audits passed with zero known high/critical issues.
- Local MCP tests, exact MCPB package validation/smoke test, Pages build, product source checks, procurement receipt contract tests and official registry/demo smoke tests passed.

This evidence applies to the PR branch only. It does not activate settings on main. OSPS Level 1 remains **not demonstrated**, chiefly because the repository is unlicensed, primary-branch controls are absent, account-level MFA and collaborator settings are unverified, and the threat model has not been independently assessed.
