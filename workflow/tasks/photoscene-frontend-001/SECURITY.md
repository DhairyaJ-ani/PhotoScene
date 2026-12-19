# Security Review

## Scope
Work order:
Risk level:
Files and execution paths inspected:
Trust boundaries:
Data classifications:

## Review areas

Assess applicability and evidence for:
- Authentication and session handling.
- Authorization and privilege boundaries.
- Tenant isolation and cross-tenant access.
- Input validation, output encoding and injection.
- CSRF, CORS and browser security.
- Secrets, credentials and key management.
- Sensitive data exposure and logging.
- File upload, download, parsing and storage.
- Database access, transactions and data integrity.
- Concurrency, retries, replay and idempotency.
- External services, webhooks and network boundaries.
- Dependencies, configuration and deployment assumptions.

Mark each area REVIEWED, NOT APPLICABLE (with reason), or NOT VERIFIED.

## Findings

For each finding record severity, exact location, attack/failure scenario, evidence, impact, confidence and remediation.

## Security tests
Record exact commands/procedures, exit codes, results and limitations.

## Conclusion
PASS / FAIL / PARTIAL / NOT VERIFIED

A security review is not complete merely because no obvious issue was noticed. Do not claim an area was reviewed unless its relevant code paths and evidence were inspected.
