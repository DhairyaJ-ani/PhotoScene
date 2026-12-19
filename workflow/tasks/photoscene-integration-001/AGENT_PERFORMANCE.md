# Agent Performance Log — photoscene-integration-001

Condensed log (time-boxed final pass per user instruction; full Playwright
three-server run intentionally skipped in favor of a direct curl proof of the
real pipeline).

## Preflight (completed earlier this session)
- Read PLAN.md, SRS/STS/ARCHITECTURE, all frontend components, both mock
  routes, e2e suite + playwright config, backend routes/store/config/types/
  aiservice, ai-service main.py/README, task-doc conventions.
- Verified rewrite syntax against installed Next.js docs
  (node_modules/next/dist/docs/.../rewrites.md): external destinations and
  `:path*` wildcards are supported.
- Confirmed backend .next build current (no rebuild needed for `npm run serve`).
- Confirmed real-stack facts: sceneId = UUID v4; imageUrl/depthMapUrl =
  `/api/files/<sceneId>/original.jpg|depth.png`; ai-service start command and
  /infer contract; prior md5-identity proof in photoscene-ai-service-001/TESTS.md.

## Implementation
1. `frontend/next.config.ts` — added 3 rewrites proxying `/api/scenes`,
   `/api/scenes/:id`, `/api/files/:path*` to `http://localhost:3200`
   (existing cacheComponents/partialPrefetching/turbopack config preserved).
2. Deleted mock routes `frontend/app/api/scenes/route.ts` and
   `frontend/app/api/scenes/[id]/route.ts` (and empty dirs); confirmed nothing
   else under app/api and no frontend code references the mock routes.
3. Rewrote `frontend/e2e/scene.spec.ts` for the real wired stack (UUID sceneId,
   real `/api/files/` URLs, on-disk persistence + byte-identity + real depth
   PNG checks, AC3b route adapted to `/api/files/*/original.jpg`, AC3 canvas
   survey + AC4 WASD/mouse-look kept). NOTE: playwright.config.ts still points
   at the old :3100 mock setup — repointing it to the wired stack is deferred
   (suite is written for `npm run dev` on :3000 with backend/ai-service
   pre-running).
4. Time-boxed verification: started ai-service (:8000) and backend (:3200),
   curl-proved the real upload→inference→ready pipeline end to end (evidence
   in commit message / follow-up report), then stopped both servers.

## Status at cutoff
- Edits 1–3 complete and committed; servers started, curl-checked, killed.
- Not done (deferred per user's time-box): frontend dev server start, full
  Playwright run, AC1–AC5 screenshot evidence, IMPLEMENTATION.md addendum,
  port-3000 stale-process cleanup.

---

## Pause-point final status (2026-12-19 — supersedes "Status at cutoff" above)

The time-box framing was retracted mid-session; the pause happened at a
later, better-verified point. Corrections to the log above:

- playwright.config.ts WAS repointed (baseURL :3000, webServer `npm run dev`,
  test timeout 180s) — no longer deferred.
- A stale pre-rewrite `next dev` on :3000 WAS killed; a fresh dev server with
  the rewrites WAS started and proxy-verified.

### Additionally verified after the cutoff (literal evidence in task IMPLEMENTATION.md §3)
1. **Real pipeline via backend :3200 (curl):** POST real JPEG → 201 UUID
   `9821aa80-d716-4503-b836-29f53e935b45` → `ready` in 2s; stored
   `original.jpg` md5-identical to upload (`b3a2bc3da22b18c73fe0d10150ccb111`);
   `depth.png` real PNG 512x512 8-bit grayscale, md5 `602eafa1...` ≠ mock
   `44b2c359...`; ai-service log shows real lazy model load +
   `infer ok: input 512x512 -> depth png 6597 bytes in 0.21s (device=cpu)` +
   `POST /infer 200 OK`.
2. **Frontend :3000 rewrites (curl through the proxy):** GET scene record →
   200 real UUID record; GET `/api/files/<id>/depth.png` → 200 image/png,
   md5 identical to on-disk real depth; POST upload → 201 UUID
   `f2327943-f1d8-4f44-9373-85508c85ea2a`; polling through :3000 → ready 2s.
3. **Shutdown:** all three servers killed; `ss -ltn` → `ALL FREE:
   3000/3200/8000`.

### Not done at pause (see task IMPLEMENTATION.md §7 for the exact ordered plan)
- Playwright suite (`frontend/e2e/scene.spec.ts`, rewritten for the real
  stack) has NEVER been executed; no browser-level AC proof; evidence PNGs
  still mock-era; `frontend/IMPLEMENTATION.md` addendum pending; TESTS.md and
  remaining convention docs pending.

**Resume from `workflow/tasks/photoscene-integration-001/IMPLEMENTATION.md`
alone — it contains every file state, server command, verified fact, and the
ordered next-step list.**