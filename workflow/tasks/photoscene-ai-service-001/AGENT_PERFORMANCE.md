# AGENT_PERFORMANCE.md — photoscene-ai-service-001

## Entry 1 — preflight, authorization, dependencies (2026-12-19)

- Full read of work order and references before any edit: `PLAN.md`, `SRS.md`, `STS.md`, `ARCHITECTURE.md`, `backend/lib/aiservice.ts`, `backend/lib/config.ts`, `backend/package.json`, `workflow/tasks/photoscene-backend-001/DECISIONS.md` (DECISION-003 = the frozen wire contract).
- Environment verified: `.venv` python 3.15.2 with torch 2.16.0+cpu (`cuda.is_available()` False), transformers 5.27.1 (imports of `AutoImageProcessor`/`AutoModelForDepthEstimation` checked against the *installed* major version, not training-data conventions), pillow 13.0.0, numpy 2.5.5. HF cache for `depth-anything/Depth-Anything-V2-Small-hf` confirmed complete (ref `5426e4f0…`, `model.safetensors` 99,173,660 bytes via snapshot→blob resolution) — no download will be needed.
- Preflight delivered; planner authorized in PLAN.md (`Status: AUTHORIZED`, 3-package install + full plan approved) before any edit. Proceeded without further pause per work order.
- `pip install fastapi uvicorn python-multipart` into the existing `.venv` → exit 0 (fastapi-0.168.3, uvicorn-0.58.0, python-multipart-0.0.37 + starlette/opentelemetry-api transitives). Side-effect check: torch/transformers versions unchanged, cuda still False.
- No frontend/backend files touched at any point (`git status` clean of both throughout).

## Entry 2 — implementation + AC1–AC5 verification (2026-12-19)

- Wrote `ai-service/main.py` (single FastAPI file: lazy-load under double-checked lock, CPU pinned + asserted, `HF_HUB_OFFLINE` set before transformers import, `local_files_only=True`, multipart `file` field, PNG output with `X-Model-Device: cpu`), plus `requirements.txt`, `README.md`, `.gitignore`.
- Started server with `HF_HUB_OFFLINE=1`; measured process start → ready = **1426 ms** with **no model-load line in the startup log** (lazy proof #1).
- Timed real requests (real 512×512 JPEG from backend storage): **REQ1 0.373 s (includes load) vs REQ2 0.177 s (cached)**; server log shows the load *inside* request 1 (`model loaded in 0.14s; device=cpu; torch.cuda.is_available()=False`). Response headers literal: `x-model-device: cpu`, `content-type: image/png`, 200.
- AC5 quantified on outputs: PNG 512×512 L, min=0 max=255, mean 58.04, std 79.79, **256 unique gray levels** (not a stub); md5-identical across requests (deterministic).
- AC4 real end-to-end: started the actual backend (`npm run serve`, Next 16.5.3, ready in 51 ms), POSTed the real image to `/api/scenes` → `processing` → polled → `ready` in 2 polls; persisted `backend/storage/86fbb2d7-…/depth.png` **md5-identical** to the isolated `/infer` output; served `depthMapUrl` → 200 `image/png`; ai-service log captured the backend's own `POST /infer 200` call. No mocks anywhere.
- Cleanup: killed both test servers via pidfiles + listener sweep; `ss -ltn` → "ports 3200 and 8000: FREE". Identified the leftover `next-server` (pid 327069) as the *pre-existing frontend* dev server (cwd=`frontend/`, started hours earlier) and deliberately left it running.
- Noted (non-blocking): two external `GET /health` probes hit :8000 mid-run → 404 (single-endpoint design); harmless, logged in records.

## Entry 3 — records + commit (2026-12-19)

- Restructured `IMPLEMENTATION.md`/`TESTS.md` to the repo's record-template headings (matching the backend-001 filled-record convention) after initially drafting free-form; all literal evidence preserved. Filled `DECISIONS.md` (DECISION-001/002/003, approval basis quoted from PLAN.md; orientation question logged as non-blocking pending decision).
- Committed `ai-service/` + this task's record dir only; pre-existing planner edit to `PLAN.md` (Authorization section) included as part of the task record. Left the unrelated working-tree change in `workflow/tasks/photoscene-backend-001/REVIEW.md` (reviewer's artifact, out of this task's commit scope) uncommitted.
- Efficiency notes: two shell-guard rejections (compound `git show` HEAD reads; one earlier HF-cache compound command) — worked around with targeted `git diff`/single-purpose commands. Self-inflicted: first startup-timing measurement broken by `&`-scoping and a `pkill -f` that matched its own shell (SIGTERM, exit 143) — both recovered cleanly, no AC impact; later commands avoided `pkill -f` and pidfile-based kills only. Everything else first-try.
