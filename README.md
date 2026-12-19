# PhotoScene

Upload a photo, get a depth map from it, and walk through it as a
first-person pseudo-3D parallax scene in the browser.

This project exists primarily as a **proof of concept for a multi-agent
development workflow**: a three-service app (frontend, backend, AI
service) built end-to-end by local LLM implementers, coordinated by
Claude as planner and independently verified by Claude as reviewer — not
hand-written.

## What it does

- Upload a photo. A local Depth-Anything V2 model (running CPU-only,
  deliberately — see below) generates a depth map for it.
- The frontend displaces a mesh using that depth map, turning the flat
  photo into a walkable scene you can explore with WASD + mouse-look.
- No cloud services, no API keys, no external network calls beyond the
  local Ollama/model endpoints — everything runs on one machine.

## Stack

- **frontend/** — Next.js 16, React Three Fiber, reuses a first-person
  camera controller pattern from an earlier sibling project.
- **backend/** — Next.js API routes handling upload, job status tracking
  (depth inference isn't instant), and local file storage.
- **ai-service/** — Python/FastAPI, serving Depth-Anything V2 Small on
  CPU only, lazy-loaded on first request.

## Why CPU-only for depth inference

The GPU on the build machine was already carrying a local LLM
(~15GB/16GB VRAM). Running a second model on GPU simultaneously risked
real resource contention. Depth-Anything V2 Small is tiny (24.8M params)
and fast enough on CPU for a one-shot, lazy-loaded inference per upload —
so it was deliberately kept off the GPU entirely. This constraint was
verified exhaustively in code review (no `.cuda()` calls, hardcoded
device, a runtime assertion that fails loudly if the model ever lands
anywhere but CPU).

## How it was actually built

Each of the three services was built as an independent work order
(`workflow/tasks/*/PLAN.md`), executed by a local implementer model, and
checked by an independent reviewer agent — not by the implementer
grading its own work. That process caught real, concrete problems before
they shipped:

- **frontend**: the first implementation attempt (a faster, less
  battle-tested local model) claimed all acceptance criteria passed.
  Independent review found four of them were wrong — including a real
  functional bug where the camera's look direction never actually
  steered movement — and a WCAG contrast failure the implementer claimed
  to have checked but hadn't. The task was handed to a second, more
  capable model, which fixed all four issues; a second independent
  review confirmed the fixes were genuine, not just re-asserted.
- **backend**: built and reviewed cleanly, with one minor defense-in-
  depth finding (a symlink-resolution gap in the file-serving route,
  not currently exploitable, flagged for future hardening).
- **ai-service**: reviewed with particular focus on the CPU-only
  constraint, since violating it would risk the exact kind of resource
  contention this project was built to avoid.
- **integration**: wiring the three services together surfaced a real
  rendering bug — a byte-stride error reading the depth map's pixel data
  that produced severe visual artifacts. This specific bug passed every
  automated/programmatic check (the canvas existed, had color variation,
  position deltas were nonzero) and was only caught by an actual human
  look at a screenshot — a genuine lesson about the limits of
  non-visual verification for visual output.

Full task records, including the review findings above in detail, live
under `workflow/tasks/`.

## Running it locally

Requires: Node.js, Python 3.x, Ollama (for the local LLM calls this
workflow used — not required to run the app itself), and the
Depth-Anything V2 Small weights cached locally via `transformers`
(`depth-anything/Depth-Anything-V2-Small-hf`).

```bash
# ai-service
cd ai-service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000

# backend (separate terminal)
cd backend
npm install
AI_SERVICE_URL=http://localhost:8000 npm run serve   # :3200

# frontend (separate terminal)
cd frontend
npm install
npm run dev   # :3000
```

Open http://localhost:3000, upload a photo, and explore.

## License

[Add one if you want this genuinely reusable — MIT is a reasonable
default.]
