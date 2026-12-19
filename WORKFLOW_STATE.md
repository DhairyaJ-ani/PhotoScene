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
