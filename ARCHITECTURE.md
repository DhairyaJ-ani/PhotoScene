# System Architecture — PhotoScene

## Component split (3-way, as planned)
- **frontend**: upload UI + 3D viewer. Assigned to qwen36-64k (fast model
  test case — fully specified once the API contract above is fixed, no
  remaining design judgment needed for this piece).
- **backend**: upload handling, job/status tracking, local storage,
  proxies to ai-service. Assigned to qwen4-64k.
- **ai-service**: Depth-Anything V2 Small inference server. Assigned to
  qwen4-64k. Built AFTER frontend and backend exist, since it needs real
  design judgment (exact response format, lazy-load mechanics) rather
  than being fully pre-specifiable like the other two.

## Key design decisions — already made, do not re-litigate
- **Depth-Anything V2 runs on CPU, not GPU.** The GPU is already
  carrying the local LLM implementer at ~46-54% CPU/GPU split on a 16GB
  card with little headroom. Running depth inference on GPU
  simultaneously risks the same VRAM-contention instability diagnosed
  earlier in this project's history (stale-service slowdowns, heavy CPU
  offload). CPU inference for a single image with the Small variant
  (24.8M params) is fast — a few seconds, not minutes — and this is a
  one-shot, lazy-loaded operation per upload, not continuous generation
  like an LLM.
- **Small variant specifically**, already downloaded and cached locally
  (depth-anything/Depth-Anything-V2-Small-hf via transformers).
- **Lazy-load on first real inference request**, cached in-process
  afterward. Never reload per request. Never eager-load at startup.
- **Backend's job/status design must account for the first request
  being slower** (model load) — expose "processing" status, poll-based,
  never a blocking request that assumes instant response.

## Dispatch sequencing
1. frontend and backend worktrees created and dispatched in parallel,
   both building against the fixed API contract in STS.md.
2. ai-service dispatched only once backend actually exists (not just the
   contract on paper) — it needs the real backend to integrate against.
3. Merge order: backend first, then frontend, then ai-service, with an
   end-to-end integration check after all three land (real upload ->
   real depth inference -> real rendered scene, not three independently
   passing test suites assumed to fit together).

## Operating mode for this project
Budget mode (not Hackathon) — this is a deliberate test of Qwen4's
capability and Budget mode's structure under real parallel dispatch, not
a speed-optimized build. Full PLAN.md/preflight/review process applies to
Medium+ risk work (backend, ai-service). The Fast Lane (per
RISK_CLASSIFICATION.md) applies to genuinely Low-risk, well-specified
changes (e.g. color/style-only changes) — use it for those specifically,
not as a general shortcut for this project.

Every dispatch, across all three worktrees, must log to its task's
AGENT_PERFORMANCE.md — model used, what was attempted, real verified
outcome, any issue. This is being tracked deliberately this run (per
user instruction) to compare against manually-tracked wall-clock time.
