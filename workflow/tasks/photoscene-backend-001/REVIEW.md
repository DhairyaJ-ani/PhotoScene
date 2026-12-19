# Independent Review — photoscene-backend-001

## Review context
Work order: PLAN.md (Medium risk, full preflight+review required)
Reviewer: Claude Sonnet 5
Files inspected: backend/app/api/scenes/route.ts, backend/app/api/scenes/[id]/route.ts,
backend/app/api/files/[...path]/route.ts, backend/lib/store.ts, backend/lib/aiservice.ts,
IMPLEMENTATION.md, TESTS.md, DECISIONS.md

## Findings
- AC3 error path: confirmed real, not swallowed/hanging. processScene's fire-and-forget
  pattern correctly transitions to status "error" with a human-readable message on
  ai-service unreachability; AbortController bounds the call so it cannot hang indefinitely.
- AC4 persistence: confirmed real. store.ts uses atomic temp-file+rename writes with no
  in-memory cache — reads hit disk every time, genuinely surviving a restart, not just a
  passing test by coincidence.
- File-serving route traversal guard: sound for the current threat model (lexical segment
  rejection + resolved-path containment check). LOW severity gap noted: no symlink
  resolution check — not currently exploitable (server controls all written filenames) but
  worth hardening defense-in-depth if that assumption ever changes.
- TESTS.md evidence: internally consistent (timestamps, MD5 comparisons, documented mock
  delay matching observed timing) — reads as a genuine captured session, not fabricated.
- Upload bounds (20MB cap, jpeg/png allowlist) are reasonable; no injection surfaces found.

## Acceptance criteria

| ID | Criterion | Verdict | Evidence |
|---|---|---|---|
| AC1 | Upload creates scene, persists original | PASS | Code matches TESTS.md claims |
| AC2 | Status transitions, both URLs populate | PASS | processScene logic traced, consistent |
| AC3 | ai-service-unreachable path graceful | PASS | Fire-and-forget + try/catch traced, not stub |
| AC4 | Persists across restart | PASS | Atomic writes, no cache, traced directly |

Git-diff scope (backend/ only, no frontend/ or ai-service/ touched):
CONFIRMED. `git show --stat c8f6ba3` filtered of backend/ lines shows only
the task's own workflow/tasks/photoscene-backend-001/ docs — zero touches
to frontend/ or ai-service/.
Build/lint/tsc live execution: NOT VERIFIED by reviewer (no shell access) —
recommend user confirm directly.

## Review conclusion
APPROVED. All four acceptance criteria verified by independent code
inspection, git-diff scope confirmed clean, one LOW-severity defense-in-
depth gap noted (no symlink resolution in file-serving route) — not
blocking, worth a future hardening pass if upload-derived filenames are
ever introduced.
