# Contributing to LEGION MCP

This repository contains MCP integrations, procurement tools, local utilities and their documentation. Changes are reviewed through GitHub pull requests; maintainers decide whether and when to merge them.

## Report a defect

Use the repository's GitHub Issues for reproducible, non-sensitive bugs and enhancement requests. Include:

- the affected component and version or commit;
- operating system, runtime and client version where relevant;
- minimal reproduction steps;
- expected and actual behaviour;
- a sanitized input or fixture that contains no customer quote, personal data, token or secret.

Do not put vulnerabilities, credentials, private customer data or exploit details in public issues. Follow [SECURITY.md](SECURITY.md) for security reports.

## Propose a code change

1. Open an issue for a substantial change so its scope and compatibility can be discussed.
2. Work on a separate branch and submit a pull request against `main`.
3. Keep the patch narrow. Explain the reason for the change, affected interfaces and compatibility impact.
4. Add or update automated tests for behaviour changes. Include deterministic fixtures where practical.
5. Run the tests documented by the affected component and state the exact commands and results in the pull request.
6. Do not include production credentials, real supplier quotations, personal data, customer logs, generated binaries or unrelated build output.
7. Do not make security claims based solely on a passing unit test or static-analysis run.

Maintainers may request changes, decline a contribution, or defer it. A public pull request is not an approval to deploy it to a production service.

## Licensing

The repository currently has no blanket root-level FLOSS licence. Public visibility does not grant permission to copy, modify, sell or redistribute files. Check the applicable licence for each component and release asset before reusing or distributing it. A future licensing change requires an explicit decision by the rights holder.
