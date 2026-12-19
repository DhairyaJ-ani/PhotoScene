# Verification Record

## Context
Work order: `workflow/tasks/photoscene-ai-service-001/PLAN.md` (AC1–AC5)
Environment: `ai-service/.venv` — python 3.15.2, torch 2.16.0+cpu (`torch.version.cuda` None, `torch.cuda.is_available()` False), transformers 5.27.1, pillow 13.0.0, numpy 2.5.5. Real backend at `backend/` (Next.js 16.5.3, `npm run serve` → :3200). Test image: real photo `backend/storage/86b4daa6-4de9-4578-be3a-82cdd300b0b9/original.jpg` (JPEG 512x512, 18926 bytes — `file`-verified; from the backend task's own testing, used read-only).
Operating mode: Budget
Commit/diff baseline: Not assumed; all evidence below is literal output from the real run on 2026-12-19 against the working tree (pre-commit).

Server started exactly as documented in `ai-service/README.md`:
```
cd ai-service && HF_HUB_OFFLINE=1 .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
```

## Results
| Check | Exact command or procedure | Exit code | Result | Evidence | Limitations |
|---|---|---:|---|---|---|
| AC1 model from local cache, no network | Server run with `HF_HUB_OFFLINE=1`; code uses `local_files_only=True`; cache inspected pre-flight | 0 | PASS | §AC1 | Offline mode makes a cache miss raise, so success proves cache hit |
| AC2 lazy-load, literal timings | Process-start timing + REQ1 vs REQ2 `curl -w '%{time_total}'` + server log | 0 | PASS | §AC2 | Single-threaded sequential requests only |
| AC3 CPU-only | Response headers (`curl -D`) + load-time log + env checks | 0 | PASS | §AC3 | Device read from live model parameters + hard assertion in code |
| AC4 real end-to-end via actual backend | Real backend `npm run serve` (:3200); POST real image to `/api/scenes`; poll to `ready`; md5 compare | 0 | PASS | §AC4 | — |
| AC5 real depth map | PIL/numpy statistics on persisted `depth.png` | 0 | PASS | §AC5 | Orientation convention deferred (documented) |
| Dependency install without torch side effects | `pip install fastapi uvicorn python-multipart` + version re-check | 0 | PASS | §Dependency install | — |

## Evidence categories
All AC evidence below is **runtime/operational verification** and **end-to-end** testing against the real service and the real backend — no mocks anywhere in the AC runs (the backend task's contract mock is superseded by this real service). Source inspection and static review are supplementary, noted per section.

### AC1 — Model loads from local cache, no network call
- Code (source inspection): both loads use `local_files_only=True`; `os.environ.setdefault("HF_HUB_OFFLINE", "1")` executes *before* the transformers import, and the server was additionally started with `HF_HUB_OFFLINE=1` in the environment. In offline mode a cache miss raises instead of downloading — a successful load *is* proof of a cache hit.
- Cache verified present pre-flight (no download triggered): `~/.cache/huggingface/hub/models--depth-anything--Depth-Anything-V2-Small-hf`, ref `main=5426e4f0f36572d16453bbda7a8389317b1bef99`, snapshot files `config.json` (950 B), `preprocessor_config.json` (775 B), `model.safetensors` → resolves to `hub/blobs/5e/5e62…`, `stat -L` = **99,173,660 bytes**.
- Server log at load time (literal):
  ```
  2026-12-19 17:09:04,313 INFO lazy model load start: depth-anything/Depth-Anything-V2-Small-hf from local cache (HF_HUB_OFFLINE=1) onto cpu
  Loading weights: 100%|██████████| 287/287 [00:00<00:00, 11041.89it/s]
  2026-12-19 17:09:04,453 INFO model loaded in 0.14s; device=cpu; torch.cuda.is_available()=False
  ```

### AC2 — Lazy-load confirmed, literal timings
Process start (fresh process, pid 1414083):
```
pid=1414083 PROCESS_START_TO_READY_MS=1426
--- startup log (note: no 'model loaded' line yet = lazy) ---
INFO:     Started server process [1414083]
INFO:     Waiting for application startup.
INFO:     Application startup complete.
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
```
Startup log contains **no model-load line** — nothing loads at start.

Request 1 (includes the lazy model load) vs request 2 (cached), same image:
```
REQ1 http=200 time_total=0.373336s bytes=6597
REQ2 http=200 time_total=0.176584s bytes=6597
```
Server log for the same two requests (proves the load happened *inside* request 1, between startup and the first response):
```
2026-12-19 17:09:04,313 INFO lazy model load start: ...
2026-12-19 17:09:04,453 INFO model loaded in 0.14s; device=cpu; ...
2026-12-19 17:09:04,679 INFO infer ok: input 512x512 -> depth png 6597 bytes in 0.22s (device=cpu)
2026-12-19 17:09:04,859 INFO infer ok: input 512x512 -> depth png 6597 bytes in 0.17s (device=cpu)
```
Honest reading: request 1 = 0.373 s vs request 2 = 0.177 s (~2.1×), and the absolute numbers are small because the model is 99 MB (safetensors mmap from page cache) on a fast CPU — the *sequence* (no load at startup, load inside request 1, faster request 2) is the verified behavior. A third, later request via the backend again took 0.18 s infer (no reload — cache holds for process lifetime).

### AC3 — CPU-only, literal evidence
- Response header on a real inference (`curl -D` output):
  ```
  HTTP/1.1 200 OK
  date: Sat, 19 Dec 2026 11:39:04 GMT
  server: uvicorn
  x-model-device: cpu
  content-length: 6597
  content-type: image/png
  ```
- Load-time log (device read from the actual model parameters after load, with a hard assertion `device == "cpu"` in code):
  ```
  model loaded in 0.14s; device=cpu; torch.cuda.is_available()=False
  ```
- Environment (pre-flight and post-install, real runs): `torch 2.16.0+cpu`, `torch.version.cuda None`, `torch.cuda.is_available() False`. Source inspection: the code has no CUDA path at all (`DEVICE = "cpu"` constant, explicit `model.to("cpu")`, no auto-detect, no fallback).

### AC4 — Real end-to-end through the actual backend
Both servers actually started: ai-service on :8000 (above) and the real backend (`cd backend && npm run serve` → `next start -p 3200`):
```
▲ Next.js 16.5.3
- Local:         http://localhost:3200
✓ Ready in 51ms
```
Real upload through the backend, then polling (literal):
```
POST /api/scenes -> {"sceneId":"86fbb2d7-0df4-410d-bd2f-8134043e3869","status":"processing"}
poll 1: status=processing
poll 2: status=ready
FINAL: {"sceneId":"86fbb2d7-0df4-410d-bd2f-8134043e3869","status":"ready","imageUrl":"/api/files/86fbb2d7-0df4-410d-bd2f-8134043e3869/original.jpg","depthMapUrl":"/api/files/86fbb2d7-0df4-410d-bd2f-8134043e3869/depth.png","error":null}
```
Persisted by the backend (real files on disk):
```
backend/storage/86fbb2d7-0df4-410d-bd2f-8134043e3869/
  depth.png     6597 bytes
  original.jpg 18926 bytes
```
Depth bytes survived the backend intact — md5 of the backend-persisted file is **identical** to the isolated ai-service response:
```
602eafa1510a9777634b537de9ec36fd  backend/storage/86fbb2d7-.../depth.png
602eafa1510a9777634b537de9ec36fd  /tmp/opencode/depth1.png   (isolated POST /infer output)
```
And the served URL works:
```
GET /api/files/86fbb2d7-.../depth.png -> http=200 type=image/png bytes=6597
```
ai-service log shows the backend's own call:
```
2026-12-19 17:10:24,894 INFO infer ok: input 512x512 -> depth png 6597 bytes in 0.18s (device=cpu)
INFO:     127.0.0.1:54514 - "POST /infer HTTP/1.1" 200 OK
```

### AC5 — Real depth map, not a placeholder
Statistics on the backend-persisted `depth.png` (identical values to the isolated outputs — byte-identical, see AC4):
```
PNG (512, 512) L min=0 max=255 mean=58.04 std=79.79 unique=256
```
A flat/stub image would have ~1 unique value; this has all 256 gray levels, full 0–255 dynamic range, std ≈ 79.8, and matches the input image's 512×512 dimensions. Deterministic: requests 1 and 2 produced md5-identical PNGs (`602eafa1…`).

### Dependency install verification (no torch side effects)
```
pip install fastapi uvicorn python-multipart
→ Successfully installed fastapi-0.168.3 opentelemetry-api-1.46.2 python-multipart-0.0.37 starlette-1.11.1 uvicorn-0.58.0
torch 2.16.0+cpu          (unchanged)
transformers 5.27.1       (unchanged)
cuda False
```

## Test quality
All AC runs exercised **real behavior**: real uvicorn process, real model from real cache, real CPU inference, the real backend server and its real route handlers, real persisted files, real network HTTP via curl. No mocks were used in any AC run. Assertions could not pass falsely: HTTP codes and bodies are curl-literal; byte-identity is md5 over the persisted file vs the isolated response; CPU-ness is read from the live model's parameter device (plus a hard in-code assertion), not assumed; "real depth map" is quantified (256 unique values, full range, std) rather than eyeballed. The lazy-load claim is backed by three independent signals (startup log silence, in-request load log, REQ1>REQ2 timing).

## Failures
No AC check failed; nothing was weakened or re-specified to pass. Process-level incidents (not test failures, recorded for honesty): the first server start's shell timing arithmetic was broken by `&`-scoping (garbage `PROCESS_START_TO_READY_MS` value) — fixed by re-running the measurement in a clean shell; a `pkill -f "uvicorn main:app"` cleanup matched its own shell command line and SIGTERM'd the wrapper (exit 143) — recovered by verifying port/process state directly and restarting without `pkill`. Neither affected any AC result.

## Unavailable checks
None — every acceptance criterion was verified in the real target environment.

## Final verification summary
Passed: AC1, AC2, AC3, AC4, AC5, dependency-install check (6/6).
Failed: none. Partial: none. Not run: none. Not verified: none.
Outstanding risks: first-request latency depends on page-cache warmth (still ~300× inside the 120 s budget); `/health` 404s from external probes are expected by design; concurrency-under-load path untested (lock correct by inspection); depth-orientation convention pending viewer task.

## Cleanup
Both servers killed after testing (pids from pidfiles + listener pids):
```
ports 3200 and 8000: FREE
```
The only remaining `next-server` process (pid 327069) is the **pre-existing frontend** dev server (cwd=`frontend/`, started 14:33, hours earlier — not started by this task) and was deliberately left running.
