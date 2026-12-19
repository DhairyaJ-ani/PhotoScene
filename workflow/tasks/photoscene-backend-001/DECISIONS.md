# Architecture Decisions and Pending Decisions

Use this record for material technical decisions, unresolved questions and rejected alternatives.

## Decision register

### DECISION-001

Status: ACCEPTED (in preflight; authorized by planner 2026-12-19)
Date: 2026-12-19
Owner: implementer (qwen4-64k), authorized by planner
Risk level: Medium
Related work order: photoscene-backend-001

#### Context
The backend must live somewhere. Two candidate locations: replace/extend the mock routes in `frontend/app/api/scenes/`, or create a separate app in the pre-created empty `backend/` directory (unconditionally authorized; STS.md explicitly permits "a separate small Node service"). Repository evidence: `frontend/IMPLEMENTATION.md` records a **committed, passing Playwright suite** (5 tests) that asserts the *mock* behavior — instant `"ready"` with `/mock/*` assets. The real backend, with ai-service absent, would return `processing`→`error`, breaking that committed evidence. ARCHITECTURE.md's merge order is backend → frontend → ai-service, and ai-service will be built against the *real* backend.

#### Decision
Build a separate, self-contained Next.js 16.5.3 app under `backend/`, served on port **:3200** (:3000 is the frontend dev server; :3100/:8000 free), scaffolded with `create-next-app@16.5.3` — the same method and exact version as `frontend/`. Frontend mocks remain untouched.

#### Invariants
- `frontend/` files are never modified by backend tasks; the frontend Playwright suite keeps passing against the mocks.
- Both apps run the identical Next/React version pair (16.5.3 / 19.3.1) — no version drift.
- The backend listens on a configurable port, defaulting to 3200 in local dev/test.

#### Alternatives
- **Replace frontend mock routes in place** — rejected: breaks the frontend's committed evidence; tangles two task codebases; forecloses independent restart/port testing.
- **Non-Next minimal Node service (e.g. Express/Fastify)** — rejected: no precedent in-repo, adds an unversioned dependency decision; create-next-app is the proven, documented method here.

#### Consequences
Integration handoff: the frontend polls relative `/api/scenes` on its own origin; pointing it at :3200 is a one-line change during the end-to-end integration task (explicitly out of scope here — "no frontend code"). Two apps to run locally; mitigated by identical scaffolding and the `serve` script.

#### Failure and recovery
If the port collides, `next start -p <port>` overrides. No shared state with the frontend — failure is isolated.

---

### DECISION-002

Status: ACCEPTED (in preflight; authorized by planner 2026-12-19)
Date: 2026-12-19
Owner: implementer (qwen4-64k), authorized by planner
Risk level: Medium
Related work order: photoscene-backend-001

#### Context
Work order AC4 requires records to survive a server restart "if file-based" — and rewards file-based. An in-memory map additionally dies on every Next dev/Turbopack module re-evaluation, which is routine during development. No DB/ORM is allowed.

#### Decision
File-based store: a single JSON document `backend/data/scenes.json` keyed by sceneId. Writes are atomic (temp file + `rename` on the same filesystem) and all read-modify-write cycles are serialized through an in-process promise-chain mutex. Uploaded originals and depth maps live in `backend/storage/<sceneId>/` (`original.jpg|png`, `depth.png`). Both directories are gitignored runtime state.

#### Invariants
- Any reader always observes a complete, valid `scenes.json` (rename atomicity); a corrupt/partial file is never visible.
- Concurrent updates never interleave (single mutex chain); the chain survives individual failures.
- A scene record exists **only after** its original image file is durably written.
- `data/` and `storage/` are never committed.

#### Alternatives
- **In-memory Map** — rejected: fails AC4, unreliable under Turbopack re-evaluation.
- **SQLite / better-sqlite3** — rejected: banned by work order ("no DB/ORM"); JSON file is sufficient at this scale and human-inspectable.
- **One file per scene** — rejected: unnecessary complexity; single-document writes are atomic anyway and scene counts are local-demo scale.

#### Consequences
Scale ceiling is one write at a time (fine for local single-user use per SRS). Restart behavior is now part of the contract and was tested (TESTS.md §AC4). Backups = copy two directories.

#### Failure and recovery
Missing `data/scenes.json` → treated as empty store (fresh start). Corrupt JSON → loud throw (surfaced as 500 with cause) rather than silent data loss. Failed write → mutex chain keeps serving; tmp files are unique per pid+timestamp so no clobbering.

---

### DECISION-003 (implementer's call per STS.md — flagged for the ai-service task)

Status: ACCEPTED (in preflight; authorized by planner 2026-12-19)
Date: 2026-12-19
Owner: implementer (qwen4-64k), authorized by planner
Risk level: Medium (defines the backend ↔ ai-service contract)
Related work order: photoscene-backend-001; consumer: future ai-service task

#### Context
STS.md fixes the public API but deliberately leaves the backend ↔ ai-service wire format and depth-map format to the implementer. ARCHITECTURE.md mandates poll-based, never-blocking behavior and states the ai-service will be built **after** the backend exists — so this contract is what the next task integrates against. Constraints: local HTTP only; first inference includes model lazy-load (tens of seconds on CPU) → calls must be backgrounded with a timeout, never sync.

#### Decision
1. **Trigger:** detached background task after the 201 response (fire-and-forget), with `AbortController` timeout `INFER_TIMEOUT_MS` (default 120000 ms). URL via `AI_SERVICE_URL` env, default `http://localhost:8000`.
2. **Request:** `POST {AI_SERVICE_URL}/infer`, `multipart/form-data`, image bytes in a `file` field (same format the client already receives from the browser).
3. **Response:** HTTP 200 with the depth map as **PNG binary** (`content-type: image/*`). Any other status or content-type is an inference failure → scene status `error` with a short human-readable message.

#### Invariants
- `POST /api/scenes` never waits for ai-service; its latency is upload+disk only.
- Every scene reaches a terminal state (`ready`|`error`) — no scene hangs in `processing` past the timeout.
- Error messages stored in `error` are short, human-readable, and never contain stack traces.

#### Alternatives
- **Sync call inside POST** — rejected: violates STS.md/NFR4 (poll-based) and ARCHITECTURE.md (never-blocking); CPU-first-inference would blow the response window.
- **Base64-in-JSON response** — rejected: ~33% size overhead, encode/decode churn, no precision benefit over PNG for a local service; PNG is lossless, directly persistable, and curl-testable (`-o`).
- **JSON URL return** (ai-service writes its own file) — rejected: couples ai-service to backend storage layout; byte transfer keeps the services independently deployable.

#### Consequences
The ai-service task must implement `POST /infer` returning `image/png` bytes (mock used in testing: `/tmp/opencode/backend-ac/mock-ai-service.cjs`, not committed). Multipart-in avoids re-encoding on the backend. 120s default timeout is generous for CPU inference but bounded; tunable via env without code change.

#### Failure and recovery
Unreachable/timeout/non-200/non-image → record flips to `error`; server stays up (proven twice consecutively in TESTS.md §AC3). Recovery = re-upload (no retry state machine in scope; STS.md does not require one).

## Pending decisions
- None blocking this task.
- **Deferred to integration task:** pointing the frontend at `http://localhost:3200` (one-line change; frontend code out of scope here).
- **For the ai-service task:** implement against DECISION-003 verbatim, or negotiate a change *before* building — the backend client is the reference implementation (`backend/lib/aiservice.ts`).