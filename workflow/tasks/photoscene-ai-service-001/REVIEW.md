# Independent Review — photoscene-ai-service-001

## Review context
Work order: PLAN.md (Medium-High risk — CPU-only is a hard constraint)
Reviewer: Claude Sonnet 5
Files inspected: ai-service/main.py, requirements.txt, README.md,
backend/lib/aiservice.ts (cross-check), IMPLEMENTATION.md, TESTS.md,
DECISIONS.md

## Findings
- AC1 (offline/cache-only load): PASS. HF_HUB_OFFLINE=1 set before the
  transformers import; both from_pretrained calls pass
  local_files_only=True. Confirmed by direct code read.
- AC2 (lazy-load, cached): PASS. Module-global model/processor,
  initialized only inside _ensure_model(), called only from /infer — not
  at startup. Correct double-checked locking via threading.Lock.
- AC3 (CPU-only, no GPU path) — CRITICAL CONSTRAINT, verified exhaustively:
  PASS. DEVICE is a hardcoded "cpu" string literal, never derived from
  torch.cuda.is_available() (which is used only for logging, never as a
  branch condition). The only .to() call is model.to(DEVICE), always CPU.
  A hard runtime assertion raises if the model's actual device isn't
  "cpu". No .cuda(), no device_map="auto", no accelerate usage anywhere.
  No GPU-touching code path exists.
- AC4 (response format matches backend): PASS. Cross-checked directly
  against backend/lib/aiservice.ts's real request/response handling —
  field name "file", image/* content-type check, PNG binary response all
  match exactly.
- AC5 (real depth map): PASS, with one caveat — normalization logic
  (min-max with divide-by-zero guard) is correct and not a stub; TESTS.md's
  literal evidence (timings, md5s, 256 unique gray levels) is internally
  consistent and has the texture of real captured output, but was not
  independently re-executed by the reviewer (no shell access in that
  session).
- requirements.txt/README: no CUDA torch dependency risk — explicitly
  documents the existing CPU-only torch install must not be replaced.
- LOW severity, non-blocking: no explicit upload size/dimension cap
  before PIL decode (PIL's default decompression-bomb protection applies
  unless disabled, which it is not). Acceptable given this is an
  internal, unauthenticated, localhost-only service per PLAN.md's
  explicit "no auth" scope.
- Scope confirmed clean (git show --stat 05ba1c7): only ai-service/ and
  its own task docs touched, nothing in frontend/ or backend/.
- __pycache__ confirmed NOT tracked in git (gitignore working correctly).

## Acceptance criteria

| ID | Criterion | Verdict | Evidence |
|---|---|---|---|
| AC1 | Offline/cache-only model load | PASS | HF_HUB_OFFLINE + local_files_only traced in code |
| AC2 | Lazy-load, cached in-process | PASS | Module-global + lock pattern traced |
| AC3 | CPU-only, no GPU code path | PASS | Exhaustive device-handling trace, hardcoded literal, defensive assertion |
| AC4 | Response format matches backend | PASS | Cross-checked against real backend code |
| AC5 | Real depth map output | PASS | Normalization logic correct; TESTS.md evidence consistent, not independently re-run |

## Review conclusion
APPROVED. The hard CPU-only constraint — the one failure mode this
project's history specifically flagged as unacceptable — was verified
exhaustively and holds. No GPU-touching code path exists anywhere in
main.py. One LOW-severity, non-blocking hardening note (explicit upload
size cap) for future consideration, consistent with backend's own minor
finding pattern.
