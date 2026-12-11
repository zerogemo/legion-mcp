# SaaS architecture and migration

The browser and CLI contracts are operational. The hosted services described here are a design.

```mermaid
flowchart LR
  Browser --> API[Versioned API]
  MCP[MCP facade] --> API
  API --> Auth[Identity and membership checks]
  API --> DB[(Tenant-scoped relational store)]
  API --> Queue[Transactional import queue]
  Queue --> Worker[Read-only adapters and existing engines]
  Worker --> DB
  Worker --> Artifacts[Private tenant-scoped object storage]
  API --> Artifacts
  API --> Observability[Redacted metrics and audit trail]
```

| Entity | Keys and scope |
| --- | --- |
| Organizations and identities | Organization ID, locale and policy version. Identity uses unique provider/subject |
| Memberships and sites | Organization and identity pair, role and site assignments. Sites carry time zone, currency and tax basis |
| Recipe versions and stock snapshots | Organization/site plus immutable recipe version or counted stock snapshot |
| Supplier offers and inputs | Organization/site, external ID and version, document reference, schema and digest |
| Jobs and reports | Organization/site, idempotency key and input digest, job lease or calculated report digest |
| Decision log | Organization/site, actor, receipt digest, action, previous record and time |
| Entitlements | Organization, plan reference and effective quotas |

Use composite foreign keys on organization/site and scoped database row policies. The request service derives tenant context from authenticated membership. The request role cannot bypass row policies. Job workers open their own tenant-bound transactions. Signed download URLs expire and bind to one authorized object. Browser sessions use secure HTTP-only cookies, CSRF protection and short session lifetime. API and MCP scopes are audience-bound. Viewer reads permitted sites, operator imports and calculates, reviewer records a decision bound to an immutable receipt, administrator manages memberships and site assignments. No purchase execution endpoint is planned.

| Proposed API | Contract |
| --- | --- |
| GET /v1/organizations/{org}/sites | Authorized sites with opaque pagination |
| POST /v1/organizations/{org}/sites/{site}/imports | Bounded CSV/JSON with schema and idempotency key. Return a job ID |
| GET /v1/organizations/{org}/sites/{site}/jobs/{id} | State and structured row diagnostics |
| POST /v1/organizations/{org}/sites/{site}/scenarios | Versioned input or immutable references. Return digest and result ID |
| GET /v1/organizations/{org}/sites/{site}/reports/{id} | Metadata and authenticated export |
| POST /v1/organizations/{org}/sites/{site}/reviews | Reviewer binds a decision to a receipt digest and policy version |
| GET /v1/organizations/{org}/exports/{id} | Authorized export of contracts, documents and manifests |

Use UTC timestamps, ISO business dates, integer minor amounts, language-neutral enums and structured errors. Reject a reused idempotency key with a different digest. Return 422 for invalid data, 429 for quotas and 404 for inaccessible tenant resources. MCP uses this same API and cannot assert its own roles or organization membership.

| Threat | Control and proof |
| --- | --- |
| Cross-tenant read/write | Test identical IDs across tenants through API, DB, jobs and downloads |
| Confused deputy | Derive context from membership and scoped credentials. Test token replay for another audience/site |
| Stale approval | Bind review to an immutable digest and policy version. Test revoked actors and concurrent changes |
| Malformed import | Bound bytes, row counts, precision and runtime. Render imported data as text and handle spreadsheet injection in spreadsheet-targeted exports |
| Duplicate events | Verify provider transport, deduplicate provider event IDs and persist checkpoints transactionally |
| Credential exposure | Exclude credentials and raw payloads from logs, fixtures and exports. Test revocation |
| Data loss or corruption | Encrypted backups, tested restoration, tenant exports and versioned verification |

Keep tiers and entitlements separate from billing events. Enforce quotas for bytes, concurrent jobs and requests. Collect latency, depth, rejection and replay rates with no supplier names, raw documents or direct customer identifiers. Agree retention, deletion and recovery objectives before taking production data.

1. Preserve legacy fixtures and run local imports in a dry-run parser with explicit site and currency mapping.
2. Add identity, authorization and relational storage. Prove tenant isolation before production storage.
3. Add transaction-backed jobs, portable exports, immutable reports and a tested backup restore.
4. Add authenticated API and MCP façades. Bind human actions to roles and preserve old evidence verifiers.
5. Pilot with consent. Use measured volume and support effort before adding quotas, subscription billing or remote connectors.

Use expand/migrate/contract migrations. Keep old data readable while backfill outputs are checked against source digests. Missing values block migration. Rollback restores the earlier application and keeps versioned source data replayable.
