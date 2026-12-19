# Work Order — photoscene-backend-001

## Identity
Task: photoscene-backend-001
Planner: Claude Sonnet 5 (low)
Operating mode: Budget
Risk level: Medium (job/status tracking, file storage, proxies to ai-service)
Status: DRAFT

## Objective
Build the PhotoScene backend: upload handling, scene job/status tracking,
local file storage, and a proxy call to the ai-service, exactly against
the API contract in STS.md.

## Requirements
Read SRS.md, STS.md, and ARCHITECTURE.md in the project root before
starting — they are the full spec, not optional background.

### Functional
- POST /api/scenes: accepts a multipart image upload, creates a scene
  record with a generated id, status "processing", stores the original
  image to local disk (e.g. under an uploads/ directory keyed by scene
  id), returns {sceneId, status} per STS.md exactly.
- GET /api/scenes/:id: returns the current scene record per the exact
  JSON shape in STS.md (sceneId, status, imageUrl, depthMapUrl, error).
- On upload, kick off (synchronously or via a background task — your
  call, state which and why) a call to the ai-service's depth-inference
  endpoint; on success, store the returned depth map to disk and update
  the scene's status to "ready" with both URLs populated; on failure,
  set status "error" with a human-readable message.
- Scene records: a simple JSON file or in-memory map is sufficient (per
  STS.md) — no real database needed. State your choice and why in
  IMPLEMENTATION.md.
- The ai-service won't exist yet when you build this — build against the
  documented contract (STS.md's "Backend <-> ai-service contract"
  section) and handle the case where it's unreachable gracefully (this
  IS a real scenario right now, not just an error-handling nicety —
  verify your error path actually triggers when nothing is listening on
  the ai-service port).

### Non-functional
- No auth, no accounts, no real database.
- Local filesystem storage only.
- Must gracefully handle "ai-service unreachable" (status "error", not a
  crash or hang) — this will be the actual state until ai-service is
  built, so this path must be genuinely tested, not assumed.

### Explicit exclusions
- No depth-map generation logic — that's ai-service's job; this task
  only calls it over HTTP.
- No frontend code.
- No real database/ORM.

## Approved design
Next.js API routes (same app as frontend, under app/api/scenes/ — or a
separate minimal Node service if you have a specific reason; state which
and why in IMPLEMENTATION.md). A small storage module (file-based scene
records + uploaded files/depth maps under a local directory) and an
ai-service client module (a simple HTTP call to the ai-service's /infer
endpoint, per STS.md).

## Risk assessment
Risk level: Medium — real stateful logic (job status, file storage,
calling another service), the one piece in this split genuinely worth a
full preflight before implementation. Per MODES.md: do the full
preflight-then-wait step for this task (unlike frontend/ai-service's
lighter treatment) — confirm your approach for status tracking and error
handling before writing code, since a subtly wrong status-transition
design is exactly the kind of "looks right, isn't" bug this framework
exists to catch.

## Constraints
Compatibility: current stable Next.js — verify via npm at implementation
time.
Operational restrictions: git add/commit only, no push/merge/rebase/
reset --hard/reflog/filter-branch/clean.

## File ownership
### Authorized files
Everything under backend/ in this repo (~/Development/PhotoScene/backend/),
OR app/api/scenes/ if you choose to build this inside the frontend's
Next.js app — state which structure you're using and why, since STS.md
left this open.

### Forbidden files
Anything under frontend/'s component tree or ai-service/ — do not create
or modify files there.

## Acceptance criteria

| ID | Criterion | Verification method | Required evidence |
|---|---|---|---|
| AC1 | POST /api/scenes accepts an upload, returns correct shape, stores the file | Real curl/HTTP test with a real image | Literal response + confirm file exists on disk |
| AC2 | GET /api/scenes/:id returns correct shape at each status | Real HTTP test across the lifecycle | Literal responses at "processing" and after |
| AC3 | ai-service-unreachable path sets status "error" gracefully, not a crash/hang | Real test — do NOT have anything listening on the ai-service port, confirm the actual behavior | Literal error response, process still running afterward |
| AC4 | Scene records persist correctly (survive a server restart, if using file-based storage) | Real test: create a scene, restart the dev server, GET it again | Literal before/after responses |

## Verification plan
Real HTTP tests (curl or a test script) against a running dev server for
every acceptance criterion — not code-read-only. The ai-service-
unreachable case (AC3) is the most important one to actually test for
real, since it's the true current state of the system.

## Permitted actions
npm install/run/build/lint, curl/HTTP testing against localhost, git
add/commit directly in this repo.

## Prohibited actions
git push/merge/rebase/reset --hard/reflog/filter-branch/clean. No
modification of frontend/'s component tree or ai-service/.

## Assumptions and pending decisions
Exact storage format (JSON file vs in-memory map) and exact API route
location (separate backend/ dir vs Next.js API routes): implementer's
choice, documented with reasoning in IMPLEMENTATION.md.

## Stop conditions
The STS.md contract appears genuinely ambiguous or contradictory for a
real implementation decision (not just "the other service doesn't exist
yet" — that's expected and handled via the error path).

## Authorization
Status: AUTHORIZED
Preflight reviewed: separate backend/ app on :3200 (keeps frontend's
committed mock-based Playwright suite intact, matches PLAN.md's
backend-first merge order). File-based scenes.json with atomic
temp-file+rename writes + per-sceneId storage dir, chosen for AC4
restart-survival. ai-service call is background/fire-and-forget (never
sync, per NFR4/ARCHITECTURE.md), with AbortController timeout so
"processing" can't hang forever. AC3 (ai-service unreachable) tested for
real via nothing listening on :8000 — accepted, this is the true current
state, not a stub. Backend -> ai-service contract: POST /infer,
multipart image, PNG binary response — accepted as backend's proposal;
ai-service task must build against this when dispatched next.
Implementer: qwen4-64k (Medium risk, per ARCHITECTURE.md).
