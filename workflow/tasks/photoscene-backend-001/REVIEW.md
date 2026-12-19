# Independent Review

## Review context
Work order:
Approved design:
Reviewer:
Files inspected:
Baseline/diff availability:

## Review method
Trace actual execution paths, callers, data flow, persistence, validation, authorization and error handling. Compare implementation with the original requirements and authorized scope. Inspect tests for meaningful coverage and false positives.

## Findings

For each finding record:
- ID and severity: CRITICAL / HIGH / MEDIUM / LOW / INFO.
- Exact file and line or symbol.
- Concrete triggering scenario.
- Expected versus actual behavior.
- Evidence from implementation or tests.
- Impact and confidence.
- Specific correction direction.
- Whether the issue is introduced or pre-existing.

Do not present speculation as a confirmed defect.

## Required technical checks
- Correctness and edge cases.
- Scope and compatibility.
- Authentication, authorization and trust boundaries.
- Input validation, injection, XSS and CSRF where applicable.
- Secrets, logging, data exposure and file handling.
- Transactions, concurrency, retries, idempotency and recovery where applicable.
- Query patterns, indexes, memory, blocking work and bundle impact where applicable.
- Dependency and configuration changes.

Mark irrelevant areas NOT APPLICABLE with a reason.

## Acceptance criteria

| ID | Criterion | PASS / FAIL / PARTIAL / NOT VERIFIED | Evidence |
|---|---|---|---|

## Review conclusion
APPROVED / CHANGES REQUIRED / BLOCKED / INCONCLUSIVE

## Re-review
Finding:
Correction inspected:
Regression evidence:
Final disposition:

A correction requires a fresh review of the affected behavior. If baseline or diff is unavailable, state the limitation and do not imply full regression certainty.
