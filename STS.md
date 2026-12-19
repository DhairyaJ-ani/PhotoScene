# System/Technical Specification — PhotoScene

## Stack
- Frontend: Next.js (App Router), React, React Three Fiber + drei
  (reusing warehouse-3d's FirstPersonMovement.tsx/Viewer.tsx patterns).
- Backend: Next.js API routes (same app, or a separate small Node
  service — implementer's call, state which and why) handling upload,
  job status, local file storage.
- ai-service: Python (FastAPI or a minimal HTTP server), transformers +
  torch (CPU build), serving depth-estimation inference over HTTP.
- Storage: local filesystem — an uploads/ directory with original images
  and generated depth maps, referenced by scene id.
- No database required — a simple JSON file or in-memory map keyed by
  scene id is sufficient at this scale (implementer's call; state choice).

## API contract (shared between frontend and backend — fixed, do not
## change without flagging to both sides)

### POST /api/scenes
Request: multipart/form-data with an image file field.
Response: `{ "sceneId": string, "status": "processing" }`

### GET /api/scenes/:id
Response:
{
  "sceneId": string,
  "status": "processing" | "ready" | "error",
  "imageUrl": string | null,
  "depthMapUrl": string | null,
  "error": string | null
}
`imageUrl`/`depthMapUrl` are null while status is "processing". On
"error", `error` contains a short human-readable message.

## Backend <-> ai-service contract
Backend calls the ai-service (local HTTP, e.g. http://localhost:<port>)
with the uploaded image, receives a depth map (image or raw array,
implementer's call — state the chosen format and why), and persists it
as a file served back via the scene's depthMapUrl.

## ai-service specification
- Model: depth-anything/Depth-Anything-V2-Small-hf, loaded via
  transformers' AutoImageProcessor + AutoModelForDepthEstimation.
- Already downloaded and cached locally (confirm via a quick load test
  before building against it — do not re-download).
- CPU only — do not move the model to GPU/CUDA under any circumstance.
- Lazy-load on first real request, cache the loaded model in the
  process's memory for the lifetime of the service.
- Expose a single HTTP endpoint (e.g. POST /infer) accepting an image
  and returning a depth map.

## Frontend viewer specification
- Reuse warehouse-3d's FirstPersonMovement.tsx and Viewer.tsx patterns
  (PointerLockControls, WASD via useFrame, camera clamped to scene
  bounds) — do not redesign movement from scratch.
- Displace a plane mesh's vertices using the depth map as a heightmap
  (or use several parallax-layered planes at different depths — state
  which approach and why) to create the walkable pseudo-3D effect.
- Poll GET /api/scenes/:id (e.g. every 1-2s) while status is
  "processing"; stop polling once "ready" or "error".

## Error handling
- Invalid/non-image upload: 400 with a clear message.
- ai-service unreachable or inference fails: scene status becomes
  "error" with a human-readable message, not a silent failure or crash.

## Performance notes
- First inference call after ai-service startup will be slower (model
  load, lazy-loaded on that first call) — expected and acceptable per
  SRS NFR4. Subsequent calls should be noticeably faster (model already
  in memory) — this is AC6, worth explicitly timing and reporting.
