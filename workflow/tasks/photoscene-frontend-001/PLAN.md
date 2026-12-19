# Work Order — photoscene-frontend-001

## Identity
Task: photoscene-frontend-001
Planner: Claude Sonnet 5 (low)
Operating mode: Budget
Risk level: Low (reuses proven warehouse-3d patterns; no backend/ai-service logic)
Status: DRAFT

## Objective
Build the PhotoScene frontend: an upload UI and a first-person 3D viewer
that renders a walkable pseudo-3D parallax scene from an uploaded photo
and its depth map, against the fixed API contract in STS.md.

## Requirements
Read SRS.md, STS.md, ARCHITECTURE.md, and DESIGN.md in the project root
before starting — they are the full spec, not optional background.

### Functional
- Simple upload UI (file input or drag-drop) that POSTs to /api/scenes
  per the STS.md contract.
- Poll GET /api/scenes/:id (1-2s interval) while status is "processing";
  stop polling on "ready" or "error"; show a clear loading state while
  processing.
- On "ready", load imageUrl + depthMapUrl into a React Three Fiber scene.
- Displace a mesh (heightmap from depth) or use layered parallax planes
  to create the walkable effect — your call which, state why in
  IMPLEMENTATION.md.
- First-person WASD + mouse-look controls, reusing the pattern from
  warehouse-3d/frontend/components/FirstPersonMovement.tsx and
  Viewer.tsx (PointerLockControls, useFrame-driven movement, camera
  clamped to scene bounds) — do not redesign movement from scratch; read
  those files for the pattern (copy/adapt, warehouse-3d is a sibling
  project, read-only reference).
- Apply the DESIGN.md color palette, with real WCAG contrast
  verification before considering any text/background pairing final
  (per ShopApp's contrast-bug lesson — verify, don't assume).

### Non-functional
- No auth, no accounts.
- Build ONLY the frontend/ directory in this repo — the backend API
  it calls does not need to exist yet; build against the STS.md contract
  and mock/stub responses for your own local testing if needed, but do
  not implement backend logic here.

### Explicit exclusions
- No depth-map generation logic (that's ai-service's job).
- No file storage/persistence logic (that's backend's job).
- No photo editing/retouching features.

## Approved design
Next.js App Router + React Three Fiber + drei, consistent with
warehouse-3d's stack. Upload component, a polling hook, and the 3D
viewer component tree, following STS.md's frontend viewer specification
section exactly.

## Risk assessment
Risk level: Low. No data layer, no auth, reuses a proven movement-control
pattern. Per MODES.md's Low-risk allowance: a lighter preflight is fine
(confirm file list and approach briefly), full per-piece commit/smoke-
test discipline is not required, but DO commit real work before
stopping (mandatory, per implementer.md). If anything about the parallax
math or depth-displacement approach turns out to need real design
judgment beyond "apply a known pattern," flag it and treat that specific
piece with more care rather than rushing it.

## Constraints
Compatibility: current stable Next.js, React, @react-three/fiber, drei —
verify via npm at implementation time, same as prior projects.
Operational restrictions: standard implementer git rules (git
add/commit only, no push/merge/rebase/reset --hard/reflog/filter-branch/
clean).

## File ownership
### Authorized files
Everything under frontend/ in this repo (~/Development/PhotoScene/frontend/).

### Forbidden files
Anything under backend/ or ai-service/ in this repo — do not create or
modify files there, even stubs, even if it seems convenient for testing.

## Acceptance criteria

| ID | Criterion | Verification method | Required evidence |
|---|---|---|---|
| AC1 | Upload UI exists and posts correctly to /api/scenes per contract | Code read + Playwright interaction | Screenshot/network log of a real upload attempt |
| AC2 | Polling logic correctly handles processing -> ready transition | Code read, and a mocked/stubbed test if backend isn't available yet | Test output or Playwright network log |
| AC3 | 3D viewer renders a scene from image + depth map data | Playwright screenshot | Screenshot of a rendered scene (can use placeholder/test depth data if backend/ai-service aren't merged yet) |
| AC4 | WASD + mouse look moves the camera | Playwright keyboard interaction + before/after screenshots | Two screenshots showing camera moved |
| AC5 | Color palette applied with verified WCAG-passing contrast | Real contrast computation (reuse ShopApp's headless-rendering approach if useful) | Contrast ratios, not just "looks fine" |

## Verification plan
Build/lint/tsc clean. Playwright-driven checks for AC1-AC4 against a dev
server, using placeholder/mock scene data since this task runs before
backend/ai-service are built. Note in IMPLEMENTATION.md that you tested
against mocked data, and what the mock shape was.

## Permitted actions
npm install/run/build/lint, Playwright browser automation against
localhost, git add/commit directly in this repo (~/Development/PhotoScene),
reading (not modifying) warehouse-3d as a reference.

## Prohibited actions
git push/merge/rebase/reset --hard/reflog/filter-branch/clean. No
modification of warehouse-3d or any file outside frontend/ in this repo.

## Assumptions and pending decisions
Mesh-displacement vs. parallax-layer approach: implementer's judgment,
documented with reasoning.

## Stop conditions
The API contract in STS.md appears insufficient to build against (a real
gap, not just "backend doesn't exist yet to test against" — contract
should still fully describe the shape).

## Authorization
Status: AUTHORIZED
Preflight (light, per Low-risk allowance): File scope confirmed as
frontend/ only, no backend/ai-service touched. Approach confirmed against
STS.md API contract and warehouse-3d reference pattern (read-only).
Implementer: qwen36-64k (ARCHITECTURE.md's designated fast-model test
case — contract and pattern are fully specified, no open design judgment
beyond the stated mesh-vs-parallax choice, which the implementer must
document reasoning for). No prior MODEL_NOTES.md evidence existed for
this model/task type at dispatch time; this dispatch is the first data
point.
