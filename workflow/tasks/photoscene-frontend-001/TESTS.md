# Verification Record

## Context
Work order:
Environment:
Operating mode:
Commit/diff baseline: Not assumed; describe available comparison evidence.

## Results

| Check | Exact command or procedure | Exit code | Result | Evidence | Limitations |
|---|---|---:|---|---|---|

Use PASS, FAIL, PARTIAL, NOT RUN or NOT VERIFIED.

## Evidence categories

Distinguish:
- Source inspection.
- Static analysis and lint.
- Type checking.
- Build/compilation.
- Unit tests.
- Integration tests.
- Database and migration tests.
- Concurrency and failure-injection tests.
- End-to-end and browser UI tests.
- Runtime/operational verification.

One category does not substitute for another.

## Test quality
Record whether tests exercised real behavior, whether mocks hide important behavior, and whether assertions could pass falsely.

## Failures
Record failed checks, relevant output, likely cause and whether the failure is introduced or pre-existing. Do not hide failures or weaken tests to make them pass.

## Unavailable checks
Record why a check could not run and classify the affected acceptance criterion NOT VERIFIED.

## Final verification summary
Passed:
Failed:
Partial:
Not run:
Not verified:
Outstanding risks:
