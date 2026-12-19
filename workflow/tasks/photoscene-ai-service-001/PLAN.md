# Work Order — photoscene-ai-service-001

## Identity
Task: photoscene-ai-service-001
Planner: Claude Sonnet 5 (low)
Operating mode: Budget
Risk level: Medium-High (real design judgment required; CPU/GPU resource
boundary is a hard constraint, not a style choice)
Status: DRAFT

## Objective
Build the ai-service: a Python HTTP server that loads Depth-Anything V2
Small and serves depth-estimation inference, called by the backend per
the contract in STS.md. Dispatched only after the backend actually
exists and is working — this task integrates against real backend code,
not just the contract on paper.

## Requirements
Read SRS.md, STS.md, and ARCHITECTURE.md in the project root before
starting. Also read backend/'s actual implementation (whatever the
backend task produced) to confirm your response format genuinely matches
what it expects — do not assume the contract doc is sufficient on its
own; cross-check against real code.

### Functional
- A single HTTP endpoint (e.g. POST /infer) accepting an image, running
  Depth-Anything V2 Small inference, returning a depth map in whatever
  format the backend actually expects (confirm by reading backend code,
  not just STS.md's placeholder language).
- Model: depth-anything/Depth-Anything-V2-Small-hf, already downloaded
  and cached locally (confirm it loads from cache without a network call
  — verify this explicitly, since "already downloaded" is a claim worth
  checking, not assuming).
- Lazy-load the model on the FIRST real inference request received,
  cache it in the process's memory for the service's lifetime. Do NOT
  load at process startup (verify this by timing: process start should
  be fast; first request should be slower than subsequent ones — measure
  and report both numbers).
- CPU only. This is a hard constraint: verify explicitly (e.g.
  `model.device` or equivalent, or system resource monitoring during
  inference) that the model never touches GPU/CUDA, even if a GPU is
  technically available on this machine. Do not move the model to GPU
  under any circumstance, including as a "safe fallback" — if CPU
  inference seems slow, that is expected and acceptable per SRS; it is
  not a problem to solve by using the GPU.

### Non-functional
- Python, FastAPI (or an equally lightweight framework — your call,
  state why), torch CPU build (already installed in
  ~/Development/PhotoScene/ai-service/.venv — use that venv, don't
  create a new one or reinstall torch with GPU support).
- No authentication.

### Explicit exclusions
- No batch processing, no job queue of its own — one image per request,
  synchronous response is fine (the backend handles its own job/status
  abstraction on top of this).
- No model fine-tuning or variant switching — Small variant only, fixed.

## Approved design
A minimal FastAPI app with one real endpoint, a module-level (or
otherwise persistent-within-process) cached model/processor pair,
initialized lazily on first use. Read the actual backend code's HTTP
client (how it calls out, what it sends/expects back) before finalizing
the exact request/response shape — this is the one place in this project
where "read the other side's real code, not just the spec doc" matters
most, since a format mismatch here would silently break the whole
pipeline.

## Risk assessment
Risk level: Medium-High. Two things make this higher risk than the other
two pieces: (1) genuine design judgment is needed (exact lazy-load
mechanics, exact response format matching real backend code, not a
fully-pre-specified task), and (2) the CPU-only constraint is a hard
system-stability requirement, not a style preference — violating it
risks the exact GPU-contention instability this project's history
(warehouse-3d, 2026-12-18) already diagnosed and fixed once. Full
preflight required before implementation. Verify the CPU-only constraint
explicitly as part of verification, not just as an assumption that
"CPU-only code naturally stays on CPU" — confirm it actually did.

## Constraints
Compatibility: Python 3.x, the existing CPU-only torch install in
ai-service/.venv — do not pip install a CUDA-enabled torch build, and
flag immediately if anything in the environment suggests GPU torch got
installed instead.
Operational restrictions: git add/commit only, no push/merge/rebase/
reset --hard/reflog/filter-branch/clean.

## File ownership
### Authorized files
Everything under ai-service/ in this repo
(~/Development/PhotoScene/ai-service/), excluding .venv/ itself (use it,
don't modify its installed packages beyond what's already there unless a
genuine missing dependency is found — then install into that same venv
and state what and why).

### Forbidden files
Anything under frontend/ or backend/.

## Acceptance criteria

| ID | Criterion | Verification method | Required evidence |
|---|---|---|---|
| AC1 | Model loads from local cache, no network call needed | Run with network disabled or monitor for outbound requests during load | Confirmation of local-cache load |
| AC2 | Lazy-load confirmed: process start is fast, first inference request is slower (model load), subsequent requests are faster | Real timing measurements, at least 2 consecutive requests | Literal timing numbers for request 1 vs request 2+ |
| AC3 | CPU-only confirmed — model never touches GPU during inference | Real check (model.device, or resource monitoring showing no GPU utilization during inference) | Literal evidence, not an assumption |
| AC4 | Response format matches what the actual backend code expects | Read backend's real HTTP client code; run an actual end-to-end call from backend through ai-service | Literal successful end-to-end response, not just an isolated ai-service test |
| AC5 | A real uploaded image produces a real depth map, not a placeholder/stub | Visual or data check on the actual output | The real depth map output (e.g. saved and inspected, or dimensions/stats reported) |

## Verification plan
Load test with timing (AC2), device check (AC3), and — critically — an
actual integration test calling the real backend's flow end-to-end
(upload through backend -> backend calls ai-service -> depth map stored
-> GET scene shows "ready"), not just ai-service tested in isolation.

## Permitted actions
Running the existing venv's python, pip install into that same venv if a
genuine missing dependency is found (state what and why), HTTP testing
against localhost, git add/commit directly in this repo, reading (not
modifying) frontend/ and backend/ for integration context.

## Prohibited actions
git push/merge/rebase/reset --hard/reflog/filter-branch/clean. No
modification of frontend/ or backend/. No GPU/CUDA torch installation
under any circumstance.

## Assumptions and pending decisions
Exact depth-map response format: determined by reading backend's actual
code at implementation time, not assumed from STS.md's placeholder
language alone.

## Stop conditions
Backend's actual integration point turns out to be fundamentally
incompatible with the documented contract (a real contradiction, not
just an undocumented detail to fill in with reasonable judgment).
The CPU-only constraint turns out to be impossible to satisfy with the
chosen framework/library combination (stop and report rather than
quietly falling back to GPU).

## Authorization
Status: AUTHORIZED
Preflight reviewed: confirmed against backend's real code (lib/aiservice.ts)
— multipart field `file` in, PNG binary `image/`* out, 120s timeout,
localhost:8000 default. venv has CPU-only torch 2.16.0+cpu confirmed
(cuda unavailable), transformers present, HF model cache confirmed
present (no download needed). Approved: install fastapi, uvicorn,
python-multipart into the existing ai-service/.venv (pure additions, no
torch change). Approved plan: FastAPI, module-global lazy-loaded
model+processor behind a lock, HF_HUB_OFFLINE=1 + local_files_only=True
for AC1, X-Model-Device header + load-time log for AC3, literal curl
timing for AC2, real end-to-end run against backend's real :3200 server
for AC4. Implementer: qwen4-64k (Medium-High risk per ARCHITECTURE.md).
