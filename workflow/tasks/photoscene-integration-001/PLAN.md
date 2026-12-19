# Work Order — photoscene-integration-001

## Identity
Task: photoscene-integration-001
Planner: Claude Sonnet 5 (low)
Operating mode: Budget
Risk level: Low-Medium (wiring only, no new business logic; touches
frontend config + removes its own mock routes, which it already owns)
Status: AUTHORIZED

## Objective
Wire the already-built, already-reviewed frontend, backend, and
ai-service together into one real end-to-end flow: real upload -> real
backend -> real ai-service depth inference -> real rendered 3D scene in
the browser. All three pieces are individually done and reviewed
(commits 4bd42d6, c8f6ba3, 05ba1c7) — this task does NOT redo their
logic, it only connects them.

## Problem
- frontend/app/page.tsx + UploadForm.tsx call relative `/api/scenes` and
  `/api/scenes/:id`, which currently hit frontend's OWN mock API routes
  (app/api/scenes/route.ts, app/api/scenes/[id]/route.ts), not the real
  backend on :3200.
- backend returns relative URLs like `/api/files/<sceneId>/<file>` for
  imageUrl/depthMapUrl — these only resolve correctly against the
  backend's own origin, not the frontend's, unless proxied.

## Approved approach
Add Next.js rewrites in frontend/next.config.ts so `/api/scenes`,
`/api/scenes/:id`, and `/api/files/:path*` are proxied to
`http://localhost:3200/api/...` (backend). Then delete/disable
frontend's own mock routes (app/api/scenes/route.ts and
app/api/scenes/[id]/route.ts) so there's no ambiguity about which one
serves a request — frontend's Playwright suite that depended on the
mock shape should be updated or clearly noted as superseded by this
real integration test.

## Requirements
- All three services must be started for the real test: ai-service on
  :8000 (.venv), backend on :3200 (npm run serve), frontend on :3000
  (npm run dev).
- Real test: open the frontend in a browser (or Playwright), upload a
  real small JPEG, watch it go processing -> ready, confirm the 3D
  viewer renders using the REAL image and REAL depth map produced by the
  real ai-service (not mock assets).
- Confirm WASD + mouse-look still works against the real rendered scene.
- Kill all three servers and confirm ports free when done.

## File ownership
Authorized: frontend/next.config.ts, frontend/app/api/scenes/* (removal
only), frontend/IMPLEMENTATION.md (addendum). Read-only: backend/,
ai-service/ (already done, do not modify).
Forbidden: any change to backend/ or ai-service/ logic.

## Acceptance criteria
| ID | Criterion | Evidence |
|---|---|---|
| AC1 | Real upload through frontend reaches real backend (not mock) | Network log / backend log showing real request |
| AC2 | Real depth inference happens (ai-service invoked, not mock) | ai-service log + backend storage showing real depth.png |
| AC3 | 3D viewer renders the real uploaded photo + real depth map | Screenshot |
| AC4 | WASD + mouse-look works on the real integrated scene | Before/after screenshots |
| AC5 | All three servers cleanly stopped afterward, ports free | ss -ltn output |

## Permitted actions
Editing frontend/next.config.ts, deleting frontend's mock API route
files, starting/stopping the three servers, Playwright/browser testing,
git add/commit in frontend/ only.

## Prohibited actions
Any modification to backend/ or ai-service/. git push/merge/rebase/
reset --hard.

## Authorization
Status: AUTHORIZED. Implementer: qwen4-64k (cross-service integration
judgment needed, not a mechanical change).
