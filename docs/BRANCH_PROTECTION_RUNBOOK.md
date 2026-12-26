# Apply branch protection to LEGION MCP

**Target:** `zerogemo/legion-mcp`, default branch `main`  
**Prepared:** 2026-12-21  
**Current verified state:** `main` is unprotected; repository rulesets list is empty. This document is a configuration runbook. It does not activate settings by itself.

## Required ruleset

In GitHub, open:

**Repository → Settings → Rules → Rulesets → New ruleset → New branch ruleset**

Configure:

| Setting | Value |
|---|---|
| Ruleset name | `protect-main` |
| Enforcement status | Active |
| Target branches | Include by pattern: `main` |
| Restrict deletions | Enabled |
| Block force pushes | Enabled |
| Require a pull request before merging | Enabled |
| Required approvals | 0 for the current single-maintainer setup; raise to 1 after a second independent maintainer is added |
| Require status checks to pass | Enabled |
| Require branches to be up to date | Enabled |
| Require conversation resolution | Enabled |
| Require signed commits | Leave disabled until the signing key and release process have been tested |
| Require code-owner review | Leave disabled while the sole code owner is also the PR author; enable after a second reviewer is assigned |

A pull request requirement with zero approvals still blocks direct updates to `main`; it does not provide independent human review. Add a second authorized reviewer before using this as an independent approval control.

## Status checks to require

After the security PR has run successfully on its final head, select these checks by their displayed GitHub names. GitHub may prefix each check with its workflow name.

- CodeQL — both matrix jobs, Python and JavaScript/TypeScript.
- Dependency Audit — locked npm dependency audit and MCPB CLI installation.
- Secret History Scan — Gitleaks full-history scan.
- Local Purchase Desk MCP — tests and no-network/package checks.
- MCPB Build — validate and smoke-test the packaged extension.
- Procurement Receipt Contract — Python and Node.js verifier tests.
- Official MCP Registry — registry record and public-demo smoke test.
- Public Site and Discovery — source metadata and discovery validation.
- GitHub Pages — static build and product-page checks.

Do not require the Scorecard workflow as a PR check: it is deliberately configured to publish only on the default branch and the weekly schedule.

If the actual check name differs, select the check that corresponds to the successful job in the PR's Checks tab. Do not select a name from memory or require a check that has not completed successfully.

## Verification after saving

1. Confirm the ruleset appears as **Active** and targets only `main`.
2. Call the GitHub branch API for `main`; it should return `protected: true` or the ruleset view should show the matching active rules.
3. Confirm required status checks are listed.
4. Open a test PR and verify that merging is blocked while any required check is failing or pending.
5. Confirm direct pushes and force pushes to `main` are rejected.
6. Confirm branch deletion is blocked.

## Operational notes

- The current security PR is intended to merge only after its full check suite is green and the product/licensing discrepancies have been reviewed.
- A ruleset is a GitHub repository setting, not a workflow file. Adding YAML or CODEOWNERS cannot enforce it.
- Do not grant the CI token repository-administration rights to let a workflow self-modify this setting.
- Keep an administrator recovery path; test the ruleset with a low-risk PR before using it as a release gate.
