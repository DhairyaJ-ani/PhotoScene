# PhotoScene ai-service

Depth-estimation HTTP server: [Depth-Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf)
(CPU-only, lazy-loaded) behind one endpoint. Called by the PhotoScene backend.

## Contract (matches `backend/lib/aiservice.ts` / backend DECISION-003)

- `POST /infer`
  - request: `multipart/form-data`, image bytes in a **`file`** field
  - response: **200**, body = depth map as **PNG binary**, `content-type: image/png`
  - any non-2xx status or non-`image/*` content-type = failure (backend flips
    the scene to `error`)
- Depth values: model-predicted depth, resized to the original image size and
  per-image min-max normalized to 0–255 (8-bit grayscale PNG). Orientation
  (which end is "near") is a viewer-side concern, not encoded here.
- Success responses carry an `X-Model-Device: cpu` header (CPU-only evidence).

## Hard constraints

- **CPU only.** Model is pinned to `cpu`; never moved to GPU, no fallback.
- **Lazy-load.** Nothing loads at process startup; the model loads on the
  first `/infer` request and stays cached in-process for the service lifetime
  (guarded by a lock, so concurrent first requests load it exactly once).
- **Offline.** `HF_HUB_OFFLINE=1` + `local_files_only=True`: the model must
  come from the local HF cache; no network call is possible.

## Run

```sh
cd ai-service
HF_HUB_OFFLINE=1 .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
```

The backend reaches it at `http://localhost:8000` by default
(`AI_SERVICE_URL`, `backend/lib/config.ts`), with a 120 s per-request timeout
(`INFER_TIMEOUT_MS`) — the first request includes the model load and is
expected to be slower (SRS NFR4; the backend is poll-based, never blocking).

## Dependencies

`.venv` (pre-existing, CPU torch). This task added only `fastapi`, `uvicorn`,
`python-multipart` — see `requirements.txt`. Do not replace torch with a CUDA
build.

Task docs: `workflow/tasks/photoscene-ai-service-001/` (IMPLEMENTATION.md,
TESTS.md).