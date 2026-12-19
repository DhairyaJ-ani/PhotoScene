# IMPLEMENTATION / STATUS REPORT — photoscene-integration-001

> **Pause-point status report (2026-12-19).** Written so a fresh session can
> resume from this document alone, without re-exploring the codebase or
> re-reading PLAN.md/SRS/STS for basic facts. Everything marked VERIFIED was
> actually run this session with the literal output recorded below.
>
> **Session-close update (2026-12-19, later same day):** §10 records the final
> consolidated status of the whole integration session (depth-displacement fix,
> orbit controls, file-picker fix, pointer-lock and stacked-dialog
> assessments). Where §4/§7 list items as outstanding, §10 supersedes them.

## 1. Task scope (authorized work order)

Wire frontend (:3000) ↔ backend (:3200) ↔ ai-service (:8000) into one real
end-to-end flow. Wiring only — no new business logic. Authorized edits:
`frontend/next.config.ts`, deletion of `frontend/app/api/scenes/*`,
`frontend/IMPLEMENTATION.md` (+ task docs). Forbidden: backend/ and
ai-service/ logic changes; git push/merge/rebase/reset --hard. Git add/commit
of frontend/ + this task dir is authorized.

## 2. Exact current state of every touched file

### 2.1 `frontend/next.config.ts` — MODIFIED (rewrite block added; verified working)

Current content in full (as of this pause):

```ts
import type { NextConfig } from "next";

const BACKEND = "http://localhost:3200";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  /**
   * Integration rewrites (workflow/tasks/photoscene-integration-001):
   * the frontend keeps calling its own same-origin /api/* paths (STS.md
   * contract), and these rewrites proxy them to the real backend on :3200.
   * External URL destinations are a supported rewrite form (see
   * node_modules/next/dist/docs/app/api-reference/config/next-config-js/
   * rewrites.md); wildcard :path* forwards multi-segment file paths.
   */
  async rewrites() {
    return [
      { source: "/api/scenes", destination: `${BACKEND}/api/scenes` },
      { source: "/api/scenes/:id", destination: `${BACKEND}/api/scenes/:id` },
      { source: "/api/files/:path*", destination: `${BACKEND}/api/files/:path*` },
    ];
  },
};

export default nextConfig;
```

### 2.2 Mock API routes — DELETED (exact paths, now absent)

- `frontend/app/api/scenes/route.ts` — deleted
- `frontend/app/api/scenes/[id]/route.ts` — deleted
- Empty dirs `frontend/app/api/scenes/`, `frontend/app/api/scenes/[id]/`,
  `frontend/app/api/` — removed.

`frontend/app/` now contains exactly: `favicon.ico`, `globals.css`,
`layout.tsx`, `page.tsx`. Verified no other frontend code references the mock
routes (only stale "mock" mentions in comments/warn text inside
`components/DepthMesh.tsx` and `components/UploadForm.tsx` — cosmetic, left
untouched as out-of-scope).

### 2.3 `frontend/e2e/scene.spec.ts` — REWRITTEN for the real stack. **NEVER EXECUTED.**

Replaces the mock-era suite (sceneId `/^test-scene-\d+$/`, `/mock/photo.jpg`
URLs). New suite (5 tests, all against `baseURL http://localhost:3000`):

- **AC1**: upload via UI → POST 201 → UUID sceneId → record persisted in
  `backend/data/scenes.json` → `backend/storage/<id>/original.jpg` exists and
  is md5-identical to `frontend/public/mock/photo.jpg`.
- **AC2**: poll to `ready` → exact URL shapes
  (`/api/files/<id>/original.jpg`, `/api/files/<id>/depth.png`) → both fetch
  through the proxy (image/jpeg, image/png) → served original md5-identical to
  upload → depth is a real 512x512 PNG distinct from the mock asset.
- **AC3**: canvas pixel survey (≥50 distinct colors, mean luminance 5–250) +
  on-disk `depth.png` real-PNG checks; writes `evidence/AC3-scene-ready.png`.
- **AC3b**: routes `**/api/files/*/original.jpg` to 404 → expects
  SceneErrorBoundary console log `"SceneErrorBoundary: scene content failed to
  render"`, canvas still attached, and exactly one known pageerror matching
  `/Could not load \/api\/files\//`; writes `evidence/AC3b-error-boundary.png`.
- **AC4**: WASD via `window.__photoSceneCamera` hook (W forward-displacement
  > 0.3, S < -0.3 along camera forward), pointer-lock mouse-look yaw > 0.02 rad
  when lock granted, arena bounds ±9.6; writes `evidence/AC4-before.png`,
  `AC4-after-forward.png`, `AC4-after-look.png`.

Uses `READY_TIMEOUT_MS = 150_000` polling budget; test asset is the real
512x512 JPEG `frontend/public/mock/photo.jpg` (18926 bytes, md5
`b3a2bc3da22b18c73fe0d10150ccb111` — same asset prior task evidence used).

### 2.4 `frontend/playwright.config.ts` — MODIFIED (verified by inspection only)

Changed from mock-era config to: `baseURL: "http://localhost:3000"`;
`webServer: { command: "npm run dev", url: "http://localhost:3000",
reuseExistingServer: true, timeout: 120_000 }`; test `timeout: 180_000`
(deliberately > the spec's 150s polling budget). Prerequisite it assumes:
backend :3200 and ai-service :8000 already running (it manages only the
frontend). NOT yet exercised by an actual Playwright run.

### 2.5 Task docs (this directory)

- `PLAN.md` — pre-existing work order (untracked before this session).
- `AGENT_PERFORMANCE.md` — created this session; has a condensed mid-work log
  plus an appended pause-point final status section.
- `IMPLEMENTATION.md` — this file.
- `TESTS.md`, `DECISIONS.md`, `SECURITY.md`, `REVIEW.md` — **not yet created**
  (convention from other task dirs; pending the Playwright run).

### 2.6 NOT yet touched (pending work)

- `frontend/IMPLEMENTATION.md` (repo-root frontend doc, 237 lines, Rev 2) —
  the work order requires appending a real-integration addendum. NOT done.
- `frontend/e2e/evidence/*.png` — still mock-era screenshots
  (AC3-scene-ready.png, AC3b-error-boundary.png, AC4-before.png,
  AC4-after-forward.png). Must be regenerated by the real Playwright run.

## 3. What is VERIFIED (literal evidence, run this session)

### 3.1 Real pipeline through backend :3200 directly (curl) — VERIFIED

Commands: `curl -s -X POST http://localhost:3200/api/scenes -F
"file=@frontend/public/mock/photo.jpg;type=image/jpeg"` then polling
`GET http://localhost:3200/api/scenes/<id>`.

Literal results:
- `POST` → `HTTP 201`, body
  `{"sceneId":"9821aa80-d716-4503-b836-29f53e935b45","status":"processing"}`
- Poll → terminal after 2s:
  `{"sceneId":"9821aa80-...","status":"ready","imageUrl":"/api/files/9821aa80-d716-4503-b836-29f53e935b45/original.jpg","depthMapUrl":"/api/files/9821aa80-d716-4503-b836-29f53e935b45/depth.png","error":null}`
- `backend/storage/9821aa80-.../`: `original.jpg` 18926 B, `depth.png` 6597 B
- Original byte-identity: both
  `backend/storage/9821aa80-.../original.jpg` and the uploaded photo md5 =
  `b3a2bc3da22b18c73fe0d10150ccb111`
- depth.png: `PNG image data, 512 x 512, 8-bit grayscale, non-interlaced`,
  md5 `602eafa1510a9777634b537de9ec36fd` ≠ mock depth md5
  `44b2c359afe02c2eac7bfd812beaca9b` (real inference output, not an asset copy)
- ai-service log (`/tmp/opencode/ai-int.log`) — real Depth-Anything inference:
  - `INFO lazy model load start: depth-anything/Depth-Anything-V2-Small-hf from local cache (HF_HUB_OFFLINE=1) onto cpu`
  - `INFO model loaded in 0.10s; device=cpu; torch.cuda.is_available()=False`
  - `INFO infer ok: input 512x512 -> depth png 6597 bytes in 0.21s (device=cpu)`
  - `INFO:     127.0.0.1:38028 - "POST /infer HTTP/1.1" 200 OK`

### 3.2 Frontend :3000 rewrites proxy to the real backend — VERIFIED

Fresh `next dev` on :3000 (stale pre-rewrite dev server killed first; config
loaded: `✓ Running next.config.ts took 15ms`). Literal results:

1. `GET http://localhost:3000/api/scenes/9821aa80-...` → `HTTP 200` with the
   **real backend record** (UUID sceneId, `status":"ready"`, `/api/files/...`
   URLs) — not the deleted mock shape (`test-scene-N`).
2. `GET http://localhost:3000/api/files/9821aa80-.../depth.png` →
   `HTTP/1.1 200 OK`, `content-type: image/png`, downloaded bytes
   `PNG image data, 512 x 512, 8-bit grayscale`, md5
   `602eafa1510a9777634b537de9ec36fd` — identical to the on-disk real depth.
3. `POST http://localhost:3000/api/scenes` (real file upload) → `HTTP 201`,
   `{"sceneId":"f2327943-f1d8-4f44-9373-85508c85ea2a","status":"processing"}`
   — UUID from the real backend; mock route is gone.
4. Polling that second scene **through :3000** → `ready` after 2s with proper
   `/api/files/f2327943-.../...` URLs.

### 3.3 Server shutdown — VERIFIED

All three servers started this session were killed; `ss -ltn` output:
`ALL FREE: 3000/3200/8000` (killed pids 2729327 uvicorn:8000, 2729361
next:3200, 2816168 next:3000).

## 4. What is NOT verified / NOT done

1. **The Playwright suite has never been executed.** It is rewritten for the
   real stack but unrun — its assertions (AC3b's expected boundary console
   string/pageerror pattern, AC3 pixel thresholds, AC4 camera-hook
   displacement values) are plausible from the mock-era runs but unproven
   against this stack. First real run may need small fixes.
2. **No browser-level proof yet** that the 3D viewer renders the real image +
   real depth (canvas survey AC3) or that WASD/mouse-look work through the
   wired stack (AC4). Curl proves the API wiring only.
3. **No fresh evidence screenshots** (evidence/ dir still mock-era).
4. **`frontend/IMPLEMENTATION.md` addendum not written** (work-order item).
5. **Task docs TESTS.md / DECISIONS.md / SECURITY.md / REVIEW.md not created.**
6. Test scenes `9821aa80-...` and `f2327943-...` now exist in
   `backend/data/scenes.json` + `backend/storage/` (harmless; backend data is
   not git-tracked — confirmed `git status` shows no backend/ modifications).

## 5. Blockers / errors encountered

**None.** No error messages were hit this session — every check passed on the
first attempt. The only notable environment fact: port :3000 was held by a
stale `next dev` of this same frontend from an earlier session (pid changed
over time; final observation `pid=2499271`, later replaced by this session's
fresh dev server pid 2816168) — killed as the plan authorizes, no conflict.

## 6. Exact commands to start all three servers (verified this session)

Order matters: ai-service → backend → frontend.

```bash
# 1. ai-service (:8000) — from repo root ~/Development/PhotoScene
cd ai-service
HF_HUB_OFFLINE=1 nohup .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 \
  > /tmp/opencode/ai-int.log 2>&1 &
# (equivalent with venv activation: source .venv/bin/activate && uvicorn main:app --host 127.0.0.1 --port 8000)
# wait: ss -ltn | grep ':8000 '

# 2. backend (:3200) — from repo root; build is CURRENT (BUILD_ID 2026-12-19 16:44),
#    no rebuild needed unless backend/ code changed (then: npm run build first)
cd backend
nohup npm run serve > /tmp/opencode/be-int.log 2>&1 &   # serve = next start -p 3200
# wait: ss -ltn | grep ':3200 '

# 3. frontend (:3000) — from repo root
cd frontend
nohup npm run dev > /tmp/opencode/fe-int.log 2>&1 &
# wait: curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/  -> 200
```

## 7. Exact next steps, in order (concrete actions)

1. Start the three servers with the §6 commands; confirm with
   `ss -ltn | grep -E ':(3000|3200|8000)[[:space:]]'` (all three listening).
2. Re-run the §3.1/§3.2 curl smoke tests to confirm the stack is live
   (expect 201 + UUID sceneId, ready in ~2s, real 512x512 depth.png).
3. Run the browser suite: `cd frontend && npx playwright test`
   (config now targets :3000, reuseExistingServer:true — it will reuse the
   running dev server; the suite writes screenshots into `e2e/evidence/`,
   overwriting the mock-era ones). Expect 5 passing tests (AC1, AC2, AC3,
   AC3b, AC4). If assertions fail (suite never ran before), fix the SPEC or
   component hooks — do not weaken assertions without noting it.
4. Sanity-check the regenerated evidence PNGs visually (viewer shows the real
   photo + displaced terrain; AC4-after-forward.png differs from AC4-before.png).
5. Append a Rev-3 addendum to `frontend/IMPLEMENTATION.md` documenting the
   real integration test + evidence (work-order requirement).
6. Create `workflow/tasks/photoscene-integration-001/TESTS.md` (real E2E
   proof, timings, md5s — follow `photoscene-ai-service-001/TESTS.md`
   conventions); update `AGENT_PERFORMANCE.md`; create remaining convention
   docs (DECISIONS/SECURITY/REVIEW) as appropriate.
7. Kill all three servers (`ss -ltnp | grep -E ':(3000|3200|8000)'` → kill
   pids) and confirm `ss -ltn` shows all three ports free.
8. `git add frontend/ workflow/tasks/photoscene-integration-001/` and commit
   the follow-up work. Do NOT stage
   `workflow/tasks/photoscene-ai-service-001/REVIEW.md` or
   `workflow/tasks/photoscene-backend-001/REVIEW.md` (other tasks' pending
   edits — leave uncommitted).

## 8. Git state at this pause

- **HEAD**: `05ba1c7` (ai-service task commit). No commits made by this
  session BEFORE this pause commit.
- **Uncommitted at time of writing** (all intentionally included in the
  pause commit made immediately after this file was written; confirm with
  `git log -1` / `git show --stat HEAD`):
  - modified: `frontend/next.config.ts`, `frontend/e2e/scene.spec.ts`,
    `frontend/playwright.config.ts`
  - deleted: `frontend/app/api/scenes/route.ts`,
    `frontend/app/api/scenes/[id]/route.ts`
  - new (this task dir): `PLAN.md` (pre-existing untracked),
    `AGENT_PERFORMANCE.md`, `IMPLEMENTATION.md`
- **Deliberately left uncommitted** (other tasks, out of scope):
  - modified: `workflow/tasks/photoscene-ai-service-001/REVIEW.md`
  - modified: `workflow/tasks/photoscene-backend-001/REVIEW.md`
- `frontend/AGENTS.md`: no churn observed (next dev did not modify it this
  session). `frontend/.next/` and `backend/data|storage/` are not tracked.

## 9. Established facts (do not re-derive next session)

- sceneId = UUID v4 (`randomUUID()`); URLs constructed by backend as
  `/api/files/<sceneId>/original.jpg` and `/api/files/<sceneId>/depth.png`
  (`backend/lib/types.ts` `toSceneResponse`).
- ai-service contract: `POST /infer`, multipart field `file`, returns PNG
  binary (`image/png`), header `X-Model-Device: cpu`; CPU-only; model
  (~99MB) lazy-loads from local HF cache under `HF_HUB_OFFLINE=1`; inference
  ~0.2s once loaded (measured 0.21s this session, 0.10s model load).
- Backend `serve` = `next start -p 3200`; frontend `serve` = `next start -p
  3100` (NOT used by the integration anymore); frontend integration runs via
  `npm run dev` on :3000.
- Test photo: `frontend/public/mock/photo.jpg`, 512x512 JPEG, 18926 bytes,
  md5 `b3a2bc3da22b18c73fe0d10150ccb111`.
- Pointer lock IS granted in headless Chromium on this machine; WASD is
  lock-independent (window key listeners). Camera exposed via
  `window.__photoSceneCamera` (SceneViewer onCreated hook).
- Canvas has `preserveDrawingBuffer` enabled → `drawImage(canvas, ...)` pixel
  surveys read real pixels.
- Prior reviewed commits: `4bd42d6` (frontend), `c8f6ba3` (backend),
  `05ba1c7` (ai-service) — nothing to redo, wiring only.

## 10. FINAL CONSOLIDATED STATUS (session close, 2026-12-19)

All four work items below are committed and verified. Commit hashes are on
`main`; the depth fix and orbit toggle were re-confirmed as ancestors of HEAD
after user-made docs commits landed on top.

### 10.1 Depth-displacement fix — DONE, commit `8e02f49`

- **Root cause:** RGBA stride bug in `parseDepthMap`
  (`frontend/components/DepthMesh.tsx`). Pre-fix code kept all 4 RGBA channels
  per pixel while `applyDisplacement` indexed `depths[py*depthW+px]` with no
  ×4 stride — so ~1/4 of mesh vertices sampled the opaque **alpha** byte
  (255 → full displacement), producing full-height spikes ("peaks").
- **Fix (parseDepthMap only; displacement indexing unchanged):**
  `heights[p] = raw.data[p * 4] / 255` — one red-channel sample per pixel,
  height array length w·h.
- **Scale/segments (unchanged):** `planeGeometry [10, 10, 80, 80]`
  (width=10, segmentsX=segmentsY=80), `maxDisplacement=2.0`, i.e.
  vertex Z = depthVal × 2.0.
- **Verified headless** against an independent Node decode of the real
  2048×2048 depth map of `test.jpg`: per-vertex Z error 5.9e-8, fracAtMax 0
  (was ≈0.25 pre-fix), zMax 1.992 = 254/255×2.0, smooth gradient, zero
  console errors. **Real-browser confirmation:** user visually confirmed in a
  real Chromium tab that displacement now matches the depth map. Closed.
- Same commit added QA affordances: `window.__photoSceneDepthMesh` hook,
  `?sceneId=` dev bypass on the viewer route, canonical test asset
  `frontend/public/mock/test.jpg` (2048×2048) and ready scene
  `f584ddad-b430-4dc6-9f04-4be96a0338f2` through the real pipeline.

### 10.2 Orbit controls — DONE, commit `951a4ea`

- Mutually exclusive control schemes: `OrbitControls` and
  `FirstPersonMovement`+`PointerLockControls` are never mounted at the same
  time. The Controls toggle swaps modes and exits stale pointer lock.
  PLC `selector="canvas"` scopes click-to-lock to the canvas only, so HUD
  clicks never request lock (removes the WrongDocumentError /
  unhandledrejection path). QA hook: `window.__photoSceneOrbitMode`.
- **Verified 10/10 text-only Playwright checks:** FP W-move 1.28u per 300ms
  hold; untrusted mousemove inert; toggle flips flag/text/aria with NO
  pointer lock on HUD clicks; orbit drag rotated camera 3.23u; wheel dolly
  −0.20u toward target; WASD inert in orbit mode (0.003 damping residual);
  clean toggle-back; zero console errors/rejections.

### 10.3 File-picker fix — DONE, commit `3a0485e`

- **User-reported failure:** clicking the upload area at `:3000/` did nothing.
  **Root cause:** the dropzone was a `div` with a JS `onClick` forwarding to
  the hidden input — inert during the dev-mode **pre-hydration window** (SSR'd
  HTML served before React attaches handlers; the route lazily compiles the
  whole three.js tree; window widens after every source edit). Stale open
  tabs also showed old behavior.
- **Fix:** the dropzone is now a `<label htmlFor="photoscene-file-input">`
  natively associated with the hidden input — browser-native activation opens
  the picker with zero JS (works pre-hydration and with JS disabled). Added
  the missing Enter/Space `onKeyDown` handler (the `role="button"` a11y gap:
  Enter previously did nothing).
- **Verified (Playwright `filechooser` probe on the warm build):** click →
  exactly 1 chooser event; Enter → +1; Space → +1;
  `javaScriptEnabled:false` context → chooser STILL opens (1 event, proving
  native pre-hydration activation); zero JS errors. DOM check: dropzone
  `TAG=LABEL`, `for`/input id match, exactly one file input (`display:none`).

### 10.4 Pointer-lock / WASD assessment

- WASD is lock-independent (window key listeners) — measured 1.28u movement
  per 300ms hold WITHOUT pointer lock. Mouse-look requires lock; headless
  pointer-lock is ambiguous on this machine, so probes never relied on it.
- `selector="canvas"` guarantees HUD/toggle clicks never request lock; zero
  rejections observed in probes.
- Real-tab behavior: click the canvas to lock, Esc to release; the Controls
  toggle never hijacks lock. Code committed; real-tab mouse-look is the only
  piece not machine-verifiable headless — user checking manually in real
  Chromium.

### 10.5 Stacked file-chooser dialog (W+Escape) assessment

**Assessed as QA-automation artifact, not reproduced as a real app bug.**
Structural evidence: single-page app (no router/nav), zero `useEffect`s in
`UploadForm`, the file input is a **sibling** of the dropzone (not nested) so
`input.click()` cannot re-enter the dropzone handler, and no code path can
stack a dialog. The empirical chooser-count probe was attempted but killed
before completion; structural analysis accepted as sufficient per planner.

### 10.6 Runtime + git state at close

- Three servers up and QA-ready: frontend :3000 (`npm run dev`), backend
  :3200 (`npm run serve`), ai-service :8000 (`HF_HUB_OFFLINE=1`) — all HTTP
  200 at close (re-checked 2026-12-19).
- Session commits in order: `8e02f49` (depth fix) → `951a4ea` (orbit toggle)
  → [user-made docs commits `77cf270`, `1f570d8`, `2761633`, `10c42f7`] →
  `3a0485e` (file-picker fix) → this docs commit.
- The full AC Playwright suite (§2.3, rewritten for the real stack) is owned
  by the separate QA agent; the text-only probes above are supplementary, not
  a replacement.
- Known minor leftovers: repo-root `frontend/IMPLEMENTATION.md` still Rev 2
  (no test.jpg / Rev-3 addendum note); `TESTS.md` for this task dir not
  created (QA agent owns the AC-suite evidence doc).