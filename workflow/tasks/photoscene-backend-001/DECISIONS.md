# Architecture Decisions and Pending Decisions

Use this record for material technical decisions, unresolved questions and rejected alternatives.

## Decision register

### DECISION-001

Status: PROPOSED / ACCEPTED / REJECTED / SUPERSEDED
Date:
Owner:
Risk level:
Related work order:

#### Context
What problem, constraints and repository evidence require a decision?

#### Decision
What exact approach is selected?

#### Invariants
What must always remain true?

#### Alternatives
What alternatives were considered, and why were they rejected?

#### Consequences
Correctness, security, performance, operational and compatibility implications.

#### Failure and recovery
Relevant partial failures, retries, concurrency, rollback and recovery behavior.

#### Evidence
Repository paths, technical documentation, tests or other evidence supporting the decision.

#### Approval
Planner:
User approval required:
User approval evidence:

## Pending decisions

| ID | Question | Why it matters | Risk | Evidence needed | Owner | Blocks implementation? |
|---|---|---|---|---|---|---|

## Rules

- Do not silently convert an assumption into an approved architecture decision.
- High-impact decisions require planner ownership and evidence.
- Qwen may identify options and risks but must not independently approve high-impact design.
- Critical operations require explicit user approval.
- A missing high-impact decision blocks implementation.
- Update or supersede decisions when new evidence invalidates them; retain the reasoning trail.
