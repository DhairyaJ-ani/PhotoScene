# Workflow State — PhotoScene

Status: PLANNING COMPLETE, READY TO DISPATCH

Operating mode: Budget
Current sequence: frontend (Low, lighter preflight) -> backend (Medium,
full preflight) -> ai-service (Medium-High, full preflight, integrates
against real backend code)

Tasks: workflow/tasks/photoscene-frontend-001/, photoscene-backend-001/,
photoscene-ai-service-001/ — each with a complete PLAN.md.

Shared reference docs: SRS.md, STS.md, ARCHITECTURE.md, DESIGN.md (all
in project root).

Model assignment: frontend on qwen36-64k (fast-model test case), backend
and ai-service on qwen4-64k. Fall back frontend to qwen4-64k if
qwen36-64k underperforms — record in MODEL_NOTES.md.

Mandatory: every dispatch logs to its task's AGENT_PERFORMANCE.md.
Fast Lane applies only to genuinely Low-risk, well-specified sub-changes
within these tasks (e.g. a color-only tweak), not as a blanket shortcut.

No worktrees — sequential execution in this single repo is sufficient
(Ollama serializes requests anyway; true parallel GPU dispatch isn't
achievable on this hardware, confirmed 2026-12-18).

Next action: user will open OpenCode and dispatch frontend first.

## Final status (2026-12-19, session end — ~4h45m total elapsed work)

All three components complete, independently reviewed, and the full
integration genuinely working:
- frontend (4bd42d6) — AC1-5 PASS, independently reviewed (caught and
  fixed 4 real defects from the initial qwen36-64k attempt: movement yaw
  bug, missing error boundary, failed WCAG contrast, missing Playwright
  evidence — fallback to qwen4-64k resolved all four, re-verified clean)
- backend (c8f6ba3) — AC1-4 PASS, independently reviewed (1 LOW-severity
  defense-in-depth note: no symlink check on file-serving route, not
  blocking)
- ai-service (05ba1c7) — AC1-5 PASS, independently reviewed, hard
  CPU-only constraint verified exhaustively with no GPU code path found
- integration (3d8af84, 8e02f49) — real end-to-end wiring plus one
  genuine bug found and fixed: RGBA stride error in DepthMesh
  displacement caused severe visual artifacts (full-height spikes
  radiating from a point). Root cause correctly diagnosed and fixed.
  VISUALLY CONFIRMED WORKING by direct human inspection after the fix —
  a real uploaded landscape photo renders as a recognizable walkable
  scene with correct depth-based parallax.

Key lesson reinforced this session: programmatic/text-only verification
(canvas exists, color variation present, position deltas nonzero) can
all pass while the actual rendered output is severely broken. No AC3
("renders correctly") claim should be accepted without an actual visual
check by a human or a genuinely multimodal reviewer — this is why
browser-qa was moved to Claude Haiku 5.5 mid-session, specifically to
restore real visual verification capability that the text-only local
model workaround had been missing.

Status: PROJECT COMPLETE for this session's scope. WASD/mouse-look
controls confirmed present and functional in the rendered scene.
