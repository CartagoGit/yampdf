---
id: x-6f2139eb
title: "The CI gate must RUN what a change touches — the toolbox image and the release manifests select a surface"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.3.0
createdAt: 2026-12-05T16:12:06.200Z
last-transition-id: e8af6de8-dda6-4a8b-9cad-058e978a8762
last-correlation-id: e8af6de8-dda6-4a8b-9cad-058e978a8762
last-transition-from: in-progress
last-transition-at: 2026-12-05T16:16:34.980Z
shipped-in:
  - "97bcb7513f6df597ac2bc85a9b38d94aa05b19df"
---

# x-6f2139eb — The CI gate must RUN what a change touches — the toolbox image and the release manifests select a surface

## goal

Every change must select the surface it touches. A change to the toolbox image or to the release manifests currently classifies as "no surface changed", so the suites that would prove it are skipped and it lands untested.

## why

An independent audit compared the paths the CI filter watches with the paths the repository actually has and found two gaps. `docker/toolbox/Dockerfile` is the image the core suite BUILDS before it runs (the suite needs php, qpdf and the sass toolchain inside it), and it is in no filter: a pull request that changes only the toolbox image selects no surface, the core suite is skipped, and a broken image lands without a single test. `releases/**` holds the manifests the release engine reads (the component registry, the policy and the ledger), and it is in no filter either: a change to the registry is classified as "nothing changed", so the release-engine checks that consume it never run for that change.

## non-goals

- No registry publication (owner-gated)
- No change to the workflow's job structure: only the surface selection changes
- No change to the release flow itself: the manifests are still read by the same engine
- No new dependency in core/

## slices

- global_gate: none

### S1 — The toolbox image and the release manifests select a surface
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: lint
- **Decisions**: The toolbox image belongs to the CORE surface: the core suite builds that image and runs the suites that need it (php, qpdf, the sass toolchain), so a change to it must run that suite. The release manifests belong to the TOOLS surface: they are the inputs the release engine reads, and the tools surface is what runs the engine's checks. The audit PROVES the coverage instead of reading it: it checks that each of the paths the repository really has that a suite consumes is in a filter, and the negative proof is the removal of the entry — the audit must fail with a message naming the path that is uncovered. SOURCE FILES: `.github/workflows/pr.yml` (the filters) and `tools/scripts/ci/workflows.script.ts` (the audit that proves them). Both are declared in Files: neither carries a `src/`-like segment, so the file-token resolver keeps them whole.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the toolbox image selects a surface: `docker/**` is watched, so a change to the toolbox image runs the suite that builds and uses it"
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the release manifests select a surface: `releases/**` is watched, so a change to the component registry is not classified as nothing changed"
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit's negative proof holds: with `docker/**` removed from the filters the audit FAILS and names the uncovered path"
  - "`bun run validate` exits 0 (the whole gate stays green)"
- shipped-in: `b33de2c75703`
- ledger: {"activeMs":23000,"agent":"qwen-4-max","at":"2026-12-05T16:16:34.345Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"},{"model":"minimax-m3.1-flash","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-6f2139eb-S1/ci-surface","wallMs":4917655}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 97bcb7513f6d, validate exit 0 and tests 55/55 claimed, no recorded run cited; acceptance 4/4: (1) Ran the command from the worktree root; exit 0 reported `pr.yml docker/** selects a surface`, and `.github/workflows/pr.yml` places `docker/**` under `core`. (2) Same audit exited 0 and reported `pr.yml releases/** selects a surface`; the workflow places `releases/**` under `tools`. (3) Verified the audit checks `filters.includes` and emits `FAIL pr.yml: docker/** selects no surface (the toolbox image the core suite builds)` when absent; the g… (4) Ran `bun run validate` from the worktree root; it exited 0 with `validate: PASS` and 33 passing checks.

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the toolbox image selects a surface: `docker/**` is watched, so a change to the toolbox image runs the suite that builds and uses it
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the release manifests select a surface: `releases/**` is watched, so a change to the component registry is not classified as nothing changed
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit's negative proof holds: with `docker/**` removed from the filters the audit FAILS and names the uncovered path
- `bun run validate` exits 0 (the whole gate stays green)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T16:12:08.840Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-6f2139eb-all-G2/ci-surface"}
