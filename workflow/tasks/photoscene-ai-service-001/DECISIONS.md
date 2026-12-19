# Architecture Decisions and Pending Decisions

Use this record for material technical decisions, unresolved questions and rejected alternatives.

## Decision register

### DECISION-001

Status: ACCEPTED (in preflight; authorized by planner 2026-12-19 — PLAN.md Authorization: "Approved: install fastapi, uvicorn, python-multipart into the existing ai-service/.venv (pure additions, no torch change)")
Date: 2026-12-19
Owner: implementer (qwen4-64k), authorized by planner
Risk level: Medium
Related work order: photoscene-ai-service-001

#### Context
The service framework and dependency strategy had to be chosen, and STS.md preferred STS (STS-preferred framework). The pre-existing `ai-service/.venv` already contained the heavy ML stack (torch 2.16.0+cpu, transformers 5.27.1, pillow, numpy) — the risk was an install that silently replaced the CPU torch build with a CUDA build or bumped transformers across a major version, breaking the CPU-only hard constraint or the verified imports.

#### Decision
FastAPI + uvicorn + python-multipart (3 packages, exactly the approved list), installed into the existing `.venv`; only the 3 new packages pinned in `requirements.txt`, preinstalled stack documented there as environment facts.

#### Invariants
- torch stays a `+cpu` build; `torch.cuda.is_available()` stays False; transformers stays 5.x as installed.
- No dependency installs beyond the approved list without renewed authorization.

#### Alternatives
- **Flask** — rejected: STS prefers STS; no native multipart `UploadFile` ergonomics; no benefit here.
- **Full re-pin / fresh venv of the entire stack** — rejected: risks torch CUDA-build substitution and re-download; the existing venv was verified working.

#### Consequences
Minimal footprint (3 pure-addition packages + 2 transitives); verified no side effects post-install (versions + cuda flag re-checked, output in TESTS.md). `requirements.txt` documents both the pins and the environment assumption, so a fresh rebuild knows exactly which CPU wheel index to use.

#### Failure and recovery
Install failures are recoverable by re-running pip (idempotent). A torch substitution would have been caught by the post-install version/cuda check and fixed by reinstalling the CPU wheel from `https://download.pytorch.org/whl/cpu` — not needed.

#### Evidence
`ai-service/requirements.txt`; TESTS.md "Dependency install verification"; PLAN.md Authorization section.

#### Approval
Planner: authorized in preflight (PLAN.md, quoted above).
User approval required: no (within preflight authorization; no new dependency classes beyond the approved list).
User approval evidence: n/a — planner-authorized.

---

### DECISION-002

Status: ACCEPTED (in preflight; authorized by planner 2026-12-19 — PLAN.md Authorization: "HF_HUB_OFFLINE=1 + local_files_only=True for AC1")
Date: 2026-12-19
Owner: implementer (qwen4-64k), authorized by planner
Risk level: Low
Related work order: photoscene-ai-service-001

#### Context
AC1 requires the model to load from the local HF cache with no network call. A silent network fetch would pass a functional test but violate the AC. Cache presence had to be established before relying on it.

#### Decision
Triple enforcement: (1) `os.environ.setdefault("HF_HUB_OFFLINE", "1")` executed in `main.py` *before* the transformers import; (2) server additionally started with `HF_HUB_OFFLINE=1` in the environment; (3) both `from_pretrained` calls pass `local_files_only=True`. Cache completeness verified pre-flight (ref `5426e4f0…`, safetensors 99,173,660 bytes resolved through the snapshot→blob link).

#### Invariants
- No code path can reach the network for model files.
- A cache miss must fail loudly (offline error), never download.

#### Alternatives
- **Rely on `local_files_only=True` alone** — rejected as sole mechanism: belt-and-braces was authorized and costs nothing; the env var also covers any incidental hub call (e.g. tokenizer/processor metadata).
- **Download at build/scaffold time** — rejected: cache already complete; download adds a network dependency to verification.

#### Consequences
Offline mode makes AC1 self-proving: the successful load in the run log *is* the cache-hit evidence.

#### Failure and recovery
If the cache were ever evicted, the service raises an offline loading error at first request (500 via HTTPException path) instead of hanging or downloading — visible and diagnosable; recovery is re-populating the cache with `huggingface-cli download` (out of scope here).

#### Evidence
`ai-service/main.py` (env setdefault + both `local_files_only=True`); TESTS.md §AC1 (cache inspection + load log).

#### Approval
Planner: authorized in preflight (PLAN.md, quoted above).
User approval required: no.
User approval evidence: n/a — planner-authorized.

---

### DECISION-003

Status: ACCEPTED (implementation detail within the authorized preflight scope; PNG-binary wire format itself frozen by backend DECISION-003 and `backend/lib/aiservice.ts`; encoding choices below made by the implementer to satisfy AC5 "real depth map" within the approved plan)
Date: 2026-12-19
Owner: implementer (qwen4-64k)
Risk level: Low
Related work order: photoscene-ai-service-001

#### Context
The contract (`backend/lib/aiservice.ts`, backend DECISION-003) fixes the response as PNG binary with an `image/*` content-type, but not the pixel encoding. AC5 requires a *real* depth map, not a placeholder; the raw model output is a float tensor at processor resolution, not directly displayable.

#### Decision
Per-image output pipeline: resize `predicted_depth` to the original image's dimensions (PIL bilinear), min-max normalize per image to 0–255, encode as 8-bit single-channel (`L` mode) PNG. Success responses also carry `X-Model-Device: cpu` (authorized in preflight as the observable CPU evidence for AC3, chosen over an extra endpoint because the work order mandates a single endpoint).

#### Invariants
- Response stays exactly 200 + `image/png` + PNG bytes (contract unchanged; the extra header is additive and ignored by the existing client).
- Every successful response is a deterministically reproducible function of the input image (md5-verified).
- No per-request state; normalization is per image, never across images.

#### Alternatives
- **16-bit PNG of raw depth** — rejected: backend persists bytes as-is and the viewer/frontend pipeline expects plain images; 8-bit grayscale is the ecosystem norm for depth visualizations and keeps the 6.6 KB payload small.
- **Fixed-range (e.g. inverse-depth) normalization** — rejected: requires calibrated assumptions about the scene; per-image min-max is assumption-free and AC5-satisfying.
- **Extra `/health`-style endpoint for device evidence** — rejected: single-endpoint work order; header + load log are sufficient and were the authorized approach.

#### Consequences
Depth-map *orientation* (which end is "near") is not encoded server-side — logged as a pending decision below for the viewer/integration task. Flat-depth inputs (dmax == dmin) are handled explicitly (all-zero output) rather than dividing by zero.

#### Failure and recovery
Undecodable/empty/non-image uploads → 400 before any model work; inference exceptions → 500 with the cause in the detail. Neither can produce a non-`image/*` 2xx, so the backend can never misread a failure as depth data.

#### Evidence
`ai-service/main.py` (normalization + header + error paths); TESTS.md §AC4/§AC5 (md5 byte-identity through the real backend; 256-unique-value statistics).

#### Approval
Planner: wire format pre-frozen by backend DECISION-003; header approach explicitly in the approved plan; encoding details within approved scope, disclosed here rather than assumed.
User approval required: no.
User approval evidence: n/a — planner-authorized.

## Pending decisions

| ID | Question | Why it matters | Risk | Evidence needed | Owner | Blocks implementation? |
|---|---|---|---|---|---|---|
| PEND-001 | Depth-orientation convention: should the viewer invert the depth map (brighter = near vs far) at render time? | Affects perceived 3D correctness in the viewer; the service deliberately does not flip | Low | Viewer task decision + visual check against real scenes | planner/viewer task | No |

## Rules

- Do not silently convert an assumption into an approved architecture decision.
- High-impact decisions require planner ownership and evidence.
- Qwen may identify options and risks but must not independently approve high-impact design.
- Critical operations require explicit user approval.
- A missing high-impact decision blocks implementation.
- Update or supersede decisions when new evidence invalidates them; retain the reasoning trail.
