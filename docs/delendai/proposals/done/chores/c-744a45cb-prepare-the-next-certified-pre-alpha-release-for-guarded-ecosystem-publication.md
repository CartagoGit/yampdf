---
id: c-744a45cb
title: "Prepare the next certified pre-alpha release for guarded ecosystem publication"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:57:22.596Z
shipped-in:
  - "079a240997fa"
---

# c-744a45cb — Prepare the next certified pre-alpha release for guarded ecosystem publication

## goal

Prepare the mechanically computed next project release, keeping component versions independent and enabling first authorized PyPI publication from exact certified main; include ready crates.io publisher and other independently reviewed current SDK changes when their gates pass.

## why

YamPdf 0.39.0 npm and Composer public receipts are recorded, and the OIDC Python publisher is now canonical. The exact plan at 8d4d52a8 computes 0.40.0 pre-alpha. The historical Python 0.15.0 archive is independently qualified and its first public distribution must be initiated from a newly certified main workflow. Rust publication implementation and managed Go proof are progressing; the project release should batch only ready, reviewed changes without deferring Python indefinitely.

## non-goals

- No manually chosen component version, lifecycle promotion, tag rewrite, external publication before exact hosted certification, or production deployment.
- Do not manufacture a Python package version if the independently released 0.15.0 source and artifact are still the correct certified package. Preserve historical registry evidence.

## slices

- global_gate: none

### S1 — Regenerate exact project and component release metadata
- **Status**: done
- **DependsOn**: [c-e6ddaec7, f-c5b5cdfb]
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `apps/downloads/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Read the exact committed target plan and regenerate only mechanical manifests/changelogs/state with prepare.script.ts. Rejoin the latest reviewed source before final generation, amend scope only for actual additional changed component outputs. Require zero plan blockers, same lifecycle stage, preserved publication receipts/qualifications, and a second idempotent prepare. Validate and obtain independent review, then require exact hosted CI and validated develop-to-main promotion. The guarded release finish dispatches authorized independent Python publication and any additional fully certified publisher supported by the final source; actual public receipts are separate follow-up work.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify mechanical version outputs, independent component identities, no blockers and unchanged historical receipts. Rerun prepare and verify no diff."
  - "Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests` with relevant publication tests, and `git diff --check`; require independent review and exact hosted certification before promotion."
- ledger: {"activeMs":744633,"agent":"gpt-6.2-sol","at":"2026-12-20T22:09:54.633Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-744a45cb-all/prepare-040-publication-release","wallMs":744633}
- shipped-in: `079a240997fa`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 079a240997fa, validate exit 0 and tests 267/267 claimed, no recorded run cited; acceptance 2/2: (1) Exact delivered tree plan baselines at 0.39.0 and computes 0.40.0 pre-alpha, with no blockers and downloads as the sole publication lane. Prepare ran twice and… (2) bun test v1.4.5 (a7733435c) Tagged v0.15.0 and published its GitHub release notes on validated main commit aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa. No publish… — Independent review found no blocking defect. Verified the exact historical commit in a detached worktree because current develop has moved on; the exact candidate prepares idempotently and preserves prior publication receipts.

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify mechanical version outputs, independent component identities, no blockers and unchanged historical receipts. Rerun prepare and verify no diff.
- Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests` with relevant publication tests, and `git diff --check`; require independent review and exact hosted certification before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T21:57:30.065Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-744a45cb-all/prepare-040-publication-release"}
