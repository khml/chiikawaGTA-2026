# Codex Template

## Purpose

This repository uses Codex-specific instructions only.
Keep this file as the single source of Codex operating policy.
Codex has no include/import mechanism for `AGENTS.md`, so all instruction
content lives inline in this file. Machine settings live in `.codex/config.toml`,
and command allow/forbid policy is enforced by Starlark rules in `.codex/rules/`.

## Project

- ちいかわタウン: a browser game prototype (Three.js) in `prototype/`. See `README.md` for the layout and `prototype/README.md` for the modules and the topic guides in `docs/`.
- Build and verify from `prototype/`: `npm run build`, `npm test`, `npm run test:browser` (needs a build first).
- The characters belong to the original rights holder; do not publish externally without the user's explicit request.

## Priority

- Primary: this `AGENTS.md` (natural-language operating policy)
- Secondary: `.codex/config.toml` (approval/sandbox/agent limits), `~/.codex/agents/*.toml` (custom subagents), `.codex/rules/*.rules` (command policy, Starlark)
- Supplementary: `~/.codex/skills/*` for Codex-compatible skills
- Do not inherit behavior from any non-Codex agent-tool files.

## Git Policy

- Commit workflow only; no push unless the user explicitly requests it.
- Commit messages should be concise, descriptive, and written in Japanese.
- Keep commits as one logical change per commit.
- Do not include reports in commits.
- Use the standard Git CLI for repository state, diff, history, staging, moves, commits, branches, and worktrees. Follow `docs/agent-execution-security.md`: inspect the current state before mutations, preserve unrelated user changes, stage only intended files, and avoid destructive Git operations unless explicitly required and authorized.

## Communication

- Use clear and concise Japanese for normal responses.
- Resolve ambiguities autonomously when the approved Goal, current Workspace, and available evidence make the correct choice clear. Ask the user only when the ambiguity changes Goal meaning, Product trade-offs, substantive scope, permissions, or blocks progress because required information/resources are unavailable.

## Development Model

- Before normal implementation, read `docs/development-model.md`, `docs/agent-development-process.md`, and the target version under `docs/product/`.
- Product Goal is the version-level To-Be and remains the upstream target for Workspace Goals.
- A normal implementation or material change uses one Goal-scoped Agent Workspace under `reports/workspaces/<workspace-id>/` unless the user explicitly requests a different process.
- The standard lifecycle is `$agent-script-align` → `$agent-script-refine` → `$agent-script-run` → `$agent-script-audit` → `$agent-script-close`. `$agent-script-refine` owns the repeated `$agent-script-create` Generation Quality Gate ↔ `$agent-script-preflight` independent-validation loop until both pass or genuine user input/resource/Goal revision/no-progress blocks convergence.
- `goal.md` is the stable local target state. `workspace.md` is the Workspace-local operating contract. `decisions.md` is the active user/owner decision register. `tasks.md` and `plan.md` are revisable routes to Goal achievement and required lifecycle completion, and `agent-script.md` is the executable form of the current route.
- Preflight or run findings feed the Route revision loop. Choose the lowest sufficient revision target in the order Agent Script → Plan → Tasks → Workspace Contract; Goal revision requires explicit user direction. Active user/owner Decisions are not autonomously rewritten.
- `history.md` records findings, revisions, and rule/decision changes as history. Current behavior is resolved from the current Goal, Workspace Contract, active Decisions, State, and Route.
- Final development acceptance is Goal-based: `$agent-script-audit` evaluates To-Be and Success Criteria with current direct evidence and, when not achieved, records a structured next-state transition to run/refine/align. `$agent-script-close` then completes the declared lifecycle work—Related Ticket/Roadmap closure, lifecycle commits, and final Git checks when applicable—before normal `closed`, without changing the Goal verdict. Plan, commit, and Ticket records provide traceability but are not Goal evidence unless the Goal explicitly says so.
- Execution authorization, child-scope inheritance, evidence states, and stop conditions are defined in `docs/agent-execution-authorization.md`.
- Use `docs/roadmap.md` for project priority, order, dependencies, and progress; completing a Workspace Goal does not imply the entire Product Goal is complete.

## Documentation Contract

This is the canonical contract for how each deliverable communicates intent. Keep
the contract here because Codex has no include/import mechanism for `AGENTS.md`.
Role instructions and reusable skills may summarize the relevant parts, but must
remain consistent with this section.

| Deliverable | Communicates | Rule |
| --- | --- | --- |
| Code | How | Express how the behavior is implemented through naming and structure. |
| Test code | What | Express what is guaranteed through test names and assertions. |
| Commit log | Why | Explain the background and intent of a new change. |
| Code comments | Intent / Why not | Explain a non-obvious purpose, why an alternative was rejected, or why a constraint must not be changed. |

### Authoring

- When writing code, tests, comments, and commits, honor all four layers.
- New commit messages must explain Why: the background, intent, or trade-off behind the change.
- Tests must state What through their names and assertions rather than repeating implementation steps.
- Comments may state the intent or purpose of a function, module, or non-obvious block when naming and structure alone do not make it clear.
- Comments may also state Why not: why an alternative was rejected or why a constraint must not be changed. Do not use comments to restate How.
- Intent comments explain the local purpose of a code element; the commit log explains the background of the change as a whole. Keep those levels distinct.
- Both Why not interpretations are valid: the reason for rejecting an alternative, and the reason a value, order, dependency, or other constraint must not be changed.

### Reviewing

- Existing commit logs (Why) are outside the audit and enforcement scope. Do not request rewriting historical commit messages or report findings against them.
- Review the changed diff only. The main review targets are Test code (What) and Code comments (Intent / Why not); Code (How) is supporting context.
- Do not mechanically require comments. Report excessive How restatements, missing intent for a non-obvious purpose, and missing Why not for non-obvious choices when they occur in the changed diff.

### Layer criteria

- **Code (How)**: Prefer clear naming and structure over explanatory prose that repeats the implementation.
- **Test code (What)**: Test names and assertions must make the expected behavior or guarantee readable without tracing internal steps.
- **Code comments (Intent / Why not)**: Use a brief intent comment when the purpose is not obvious from the code. Also accept rejected-alternative rationale and constraint or hazard warnings. A comment that contradicts the implementation is the most serious violation.

### Documentation Contract review

General quality review remains the responsibility of `reviewer`. The dedicated
`doc-contract-reviewer` role and `$doc-contract-review` skill own this contract
as a separate review concern and return findings to the root/main parent.

## Subagent Policy

- Prefer the custom roles under `~/.codex/agents/`. Use built-in agent types only as a compatibility fallback when the requested custom role is unavailable.
- Use `researcher` for repository-local investigation and `market-researcher` for external research. Use `planner`, `developer`, `reviewer`, `doc-contract-reviewer`, `security-auditor`, and `test-engineer` according to their descriptions.
- `senior-planner` and `senior-developer` are intermediate escalation roles. Use the corresponding standard agent first unless the user explicitly asks to use the relevant senior role. An explicit user request allows direct invocation without a prior standard-agent attempt or escalation packet; pass that request and the original goal and acceptance criteria to the senior agent, plus the assigned scope and worktree for `senior-developer`.
- `lead-planner` and `lead-developer` are final escalation roles. Use them after the corresponding senior role made a substantive attempt and returned evidence of an unresolved planning or implementation blocker. An explicit user request allows direct invocation without lower-level attempts; pass the explicit request, original goal, acceptance criteria, assigned scope, worktree when applicable, prior attempts, blocker, evidence, and alternatives tried. Do not infer direct invocation from task complexity or from a generic request to plan or implement.
- Missing credentials, permissions, external availability, unresolved requirements, and user decisions are not senior or lead escalation conditions; return those blockers to the user.
- Read-only agents, including `doc-contract-reviewer`, return findings through their final response. They do not write report files; the parent agent owns integration and any persisted report.
- Give each writing agent a bounded scope. Concurrent writing agents must use non-overlapping worktrees or otherwise isolated paths. Preserve unrelated user and concurrent-agent changes.
- For delegation under an Agent Workspace Run, pass the absolute path of the current `run.md`, the `workspace_id`, current versions, `authorization.status`, authorization source, inherited scope (work, paths, operations), and expiry. A child scope is a subset of the parent scope.
  - The subagent reads `run.md` and confirms that the versions, status, and authorization source match, that the inherited scope stays within the `run.md` scope and the expiry does not go beyond it, and that the Run has not ended or expired. If it cannot read the file or any condition cannot be confirmed, it stops and returns `exception_pending` to the parent.
  - Exception: `$base-model-handoff` auditors receive only the fixed payload defined by that skill; its contract overrides the items above.
  - Delegation outside a Run (for example read-only investigation during align or refine, and preflight) follows the brief of the invoking skill.
- With or without a Run, a subagent does not perform scope expansion, deadline extension, plan changes, push, destructive operations, reading secrets, or operations on another repository or external service that neither the brief nor the inherited scope includes; it returns `exception_pending`.
- Run orchestration skills that spawn subagents only from the root/main session. A subagent must return a handoff request to its parent instead of attempting another delegation layer.
- Do not run `$base-model-handoff` automatically. Use it only when the user explicitly requests that handoff audit. When explicitly requested, run it from the root/main session and follow that skill's own comparison contract. Its absence is not a standard review blocker.
- The project limits delegation to `max_depth = 1`: subagents cannot spawn another layer. The configured sandbox is a default and can be overridden by live parent permissions, so read-only roles also prohibit writes in their instructions.

## Security / Safety

- Do not read obvious secret files (for example `.env*`, `*.pem`, `*.key`, `credentials.json`, `secrets.json`) unless absolutely necessary and explicitly requested.
- Do not read SSH private keys (`id_rsa`, `id_rsa.*`, `id_ed25519`, `id_ed25519.*`) unless explicitly requested.
- Do not read cloud credentials (`.aws/credentials`, `.aws/config`) unless explicitly requested.
- Do not read package authentication files (`.npmrc`, `.netrc`, `.pypirc`) unless explicitly requested.
- Avoid destructive commands (`rm -rf`, force reset/rewrite operations, destructive git operations) without explicit user confirmation.

## Ticket-Driven Workflow

### Ticket Management

- All tasks are tracked as text files under `tickets/`.
- File naming format: `<4-digit-ticket-number>_<ticket-title>.txt`
- Use the four-digit ticket number obtained through `apcli` as the ticket ID. Never append a suffix such as `_1` after issuance. Get a separate number for child or follow-up work and link the tickets through dependencies.
- A new ticket filename title must not begin with one or more ASCII digits followed by `_`; that shape is reserved to reject ambiguous sub-ticket filenames such as `0043_1_feature.txt`.
- Numbers at or above `10000` are outside the four-digit contract and must stop ticket creation; do not replace server numbering with a local number.
- See the Agent Portal CLI skill (`~/.codex/skills/apcli/SKILL.md`) for profiles, JSON output, exit codes, and failure contracts.
- Every service command needs the acting identity: pass `--profile <name>` before the command or set `APCLI_PROFILE`. The profile holds the connection origin and credentials; use your own profile, never another identity's. If you have no profile, follow the `$apcli` skill section on creating one (`apcli profile create`); create it only when the user asks for it.
- `project-init` must create the project-local `.apcli.toml` with an explicitly chosen `system_code` through `apcli config init --system <code>`. `.apcli.toml` holds only non-secret project settings; it never contains a server URL or credentials.
- In a generated project root, resolve `apcli` from PATH (`command -v apcli`) and confirm with `apcli config show` that `settings.system` comes from the project-local `.apcli.toml`.
- Historical root repository records such as `0006_1` are migration records.
- `tickets/done/` is an archive area and should generally not be edited; explicit review/audit work and the autonomous root's evidence-backed normalization are exceptions.
- The frontmatter (FM) `status` field is the canonical machine-readable value. The prose "## Ticket Status" section is a human-readable mirror; when the two conflict, FM wins.
- `status` vocabulary: `todo` (not started), `blocked` (unmet/unverifiable/dependency wait), and `done` (completed). Values are lowercase English.
- Acceptance criteria use `[x]` for achieved, `[~]` only when the approved Workspace Goal/Tasks explicitly marked the condition out of scope before execution and recorded the reason and required approval, and `[ ]` for unmet, unverified, unavailable, review-pending, judgment-pending, skipped, or not-run conditions. A done ticket must have evidence and no `[ ]`; a blocked ticket must record reason, attempts, verification, and a restart condition in `## Autonomous Enhance Updates`.
- A done ticket must preserve its historical completion records and add exactly one `## 完了証跡 canonical-v1` section. Add one criterion record per `[x]`/`[~]` item; each `[x]` record has distinct implementation, test, and documentation `path:line` evidence plus a reachable commit and recorded `exit 0` verification. Confirm this correspondence by reading the ticket and the referenced files before marking it done.
- Canonical evidence paths are project-root-relative regular non-symlink files, and referenced commit-time lines must be non-empty and free of forbidden control bytes. Do not use generic success notes, empty/table-separator lines, reused evidence, or unverified paths as completion evidence. Use the standard Git CLI to inspect the relevant repository, revision, and commit reachability when Git-derived evidence is required.
- FM `status` and the prose "Ticket Status" section are user-owned and must not be edited by Codex unless explicitly requested.
  - Exception: the autonomous-enhance loop and the ticket-done skill may synchronize `todo`/`blocked`/`done`, move tickets, and update the roadmap when their completion or audit authority applies; the reason and evidence must be recorded.
- FM fields `id`/`title`/`priority`/`tags`/`depends_on`/`blocks` are agent-editable metadata; agents may set or update these when creating or editing tickets (separate from the user-only rule for `status`).
- Commit messages must be written in Japanese.
- During development, do not accumulate multiple independent verified changes into one large uncommitted diff. The Route must plan logical commit checkpoints, and `agent-script-run` must commit verified logical units while excluding pre-existing/unrelated changes.

### New Ticket Commit

Before creating a ticket file, verify the resolved settings and the Agent Portal connection. Check the system code from `.apcli.toml` and the connection from the profile.

```bash
apcli config show
apcli --profile <profile> config show
apcli --profile <profile> health
```

For each ticket, run `apcli --profile <profile> number increment` exactly once. Require exit code `0`, `status` equal to `ok`, `data.system_code` equal to the intended system, and `data.ticket_number` as a positive integer; zero-pad it to four digits, and then create the ticket file with `apcli ticket create <number> <filename>` by passing the body on stdin. Do not create a file when increment fails or its result is not trustworthy, and do not bypass `apcli ticket create` with a direct overwrite.

`apcli` never resends an update by itself. If the result is unknown after the request was sent (`status: unknown`, exit code `5`), run `apcli --profile <profile> number get` and stop for manual resolution; do not increment again. If file creation fails after a successful increment, resume with the already-issued number rather than requesting another number. Never fall back to local numbering.

After creating a ticket file, commit the ticket work.

1. Stage `tickets/<number>_<title>.txt`.
2. Use a Japanese commit message, for example: `チケット追加: <number> <title>`.
3. Create and commit multiple tickets one at a time so every number comes from one increment request.

### Roadmap Integration

- `docs/roadmap.md` defines ticket order and dependencies when present.
- When asked to follow the roadmap, read `docs/roadmap.md` and identify the next target ticket.
- If tickets have dependencies, complete dependency tickets first.

### Development Steps

Ticket work uses the standard Goal Workspace lifecycle rather than a separate implementation path.

1. Read the Ticket, Product Goal, and related project state needed to understand the requested gap.
2. Run `$agent-script-align` to create or select the Agent Workspace and establish `goal.md`, `workspace.md`, and `decisions.md`. Record Goal-source Tickets as Related Tickets and mark whether normal closure requires them to be done.
3. Run `$agent-script-refine`. `$agent-script-create` must first construct a Route whose Generation Quality Gate passes: every Success Criterion has a complete realization/verification/evidence path, required work is split into `execution_stage: run | close`, verified logical-unit commit checkpoints are planned, and applicable Ticket/Roadmap/Final-Git closure work is included. `$agent-script-preflight` then independently validates the same Goal Coverage and Lifecycle Coverage. Both must pass before `ready`.
4. Stop for the user only when Goal revision, Product judgment, substantive scope expansion, unavailable information/resources, or no-progress prevents reaching `ready`.
5. Run `$agent-script-run` to implement and verify the current Route. In Git repositories, commit each verified logical unit at the planned checkpoint; inspect status/diff, stage only intended paths, use a Japanese commit message, and never mix pre-existing/unrelated changes.
6. Run `$agent-script-audit` to evaluate the approved Goal against current direct evidence. If the Goal is not achieved, record Gap IDs, next action, revision target, and resume condition, then continue autonomously through run/refine/align when no user decision, resource block, no-progress condition, or time limit prevents progress.
7. When `goal_achieved`, run `$agent-script-close`. Normal `closed` requires the Close Precheck and Final Closure Gate: closure-required Related Tickets must be done, Roadmap sync and lifecycle management commits must be complete when applicable, and Workspace-owned uncommitted changes must be zero.
8. `$agent-script-close` may invoke `$ticket-done` as standard closure work for declared closure-required Related Tickets; `$ticket-done` invokes `$roadmap-sync`, and both complete before Workspace `closed`. Push, deploy, external report upload, and other external effects still require explicit authorization or an explicit project rule.
9. If the user explicitly requests closure with open Tickets or Workspace-owned uncommitted changes, record those open items and use `closed_with_open_items` or another non-normal closure state rather than `closed`.

### Reports

- The Agent Workspace under `reports/workspaces/<workspace-id>/` is the primary development record for Goal, Workspace-local rules, user/owner Decisions, Route, preflight, run, history, audit, and closure.
- If Ticket management requires a separate completion summary, write it under `reports/` using `<4-digit-ticket-number>_<ticket-title>_<YYYYMMDD>_report.txt` and keep it concise.
- Do not commit files under `reports/` by default.

### Report Format

```text
Ticket: <number> <title>
Date: <YYYY-MM-DD>

## What I changed
- <items>

## Commit
- <hash>: <message>

## Assumptions
- <if any>

## Findings
- <if any>
```

### Out-of-Scope Findings

- Classify a newly observed out-of-scope finding against the current Goal, Workspace Contract, and active Decisions, then record the resulting history entry and any reactivation condition in `history.md`.
- Include relevant findings in a separate Ticket summary only when that summary is being produced.

### Ticket Format

Use this format when creating a new ticket:

```text
---
id: "<4桁番号>"
title: "<チケットタイトル>"
status: "todo"
priority: "<high|medium|low>"
tags: []
depends_on: []
blocks: []
---
Ticket Number: <4-digit-number>
Title: <ticket-title>

---

## Summary
<what this ticket does>

## Background
<why this ticket is needed>

## Scope
- <specific items>

## Acceptance Criteria
- [ ] <checkable completion condition 1>
- [ ] <checkable completion condition 2>

## Priority
<High|Medium|Low>

## Dependencies
- <dependent tickets, if any>

---

## Ticket Status
Not started
```

### File Moves And Renames

- Move or rename tracked ticket files with `git mv` when convenient, then verify the resulting Git diff. A normal filesystem move is also acceptable when the final Git diff is correct.
- Do not recreate moved ticket files with write operations, because that loses history continuity.

## Review Guidelines

### Focus Areas

- Requirement coverage and acceptance criteria.
- Logical correctness.
- Edge cases (empty values, boundary values, exceptional flows).
- Error handling.
- Security (input validation, auth/authz, information leakage).
- Performance (N+1 issues, unnecessary work, resource use).
- Test coverage and quality.
- Readability and maintainability.
- Documentation consistency.

### Severity

- **Critical**: must be fixed before moving forward.
- **Warning**: strongly recommended; major items may require rework.
- **Suggestion**: optional improvements for future iterations.

### Decision Rules

- Any Critical issue must be fixed.
- Warning issues that are major require rework consideration.
- Suggestions can be deferred to later updates.

### Documentation Contract (separate concern)

- The four-layer role split and its authoring/reviewing rules are defined in the `## Documentation Contract` section above.
- `doc-contract-reviewer` and `$doc-contract-review` review that contract specifically. General `reviewer` findings should not duplicate this specialized concern.

## References

- Machine settings (approval policy, sandbox mode): `.codex/config.toml`
- Command allow/forbid policy (Starlark, enforced by Codex): `.codex/rules/default.rules`
