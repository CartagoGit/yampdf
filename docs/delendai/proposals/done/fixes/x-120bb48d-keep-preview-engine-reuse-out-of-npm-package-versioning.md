---
id: x-120bb48d
title: "Keep Preview engine reuse out of npm package versioning"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T03:36:55.883Z
shipped-in:
  - "3f5e0fba65381b54262bb7bcd507e1e63143e9fe"
---

# x-120bb48d — Keep Preview engine reuse out of npm package versioning

## goal

Keep npm and runner versions stable when only Preview certification reuses an already built engine.

## why

The read-only Release Engine plan from v0.57.0 to d077c302 currently proposes npm 0.18.6 and runner 0.1.30. The package source trees are byte-identical. The only modified npm production input is an optional engine reuse branch used exclusively by the packaged Preview workflow. The ordinary publisher still invokes the same frozen install, engine build, browser verification and packaging commands.

## non-goals

- Publishing, editing the release ledger, weakening package fingerprints, replacing the shared package preparation command sequence, or changing the historical cold path.

## slices

- global_gate: none

### S1 — Own the staged engine seam in the Preview workflow
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/prepare-npm-candidate.script.ts`, `new:tools/scripts/package/prepare-preview-npm-candidate.script.ts`, `tools/scripts/package/prepare-npm-candidate.spec.ts`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Restore the certified production entry point byte for byte. Use its existing command executor to reuse a verified engine in the Preview adapter, skipping only the engine Cargo invocation. Require a regular exact staged digest before any command runs. Route historical preparation to the normal cold entry point. Keep package fingerprints over the real production inputs.
- acceptance:
  - "Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/ci/preview-sdk-workflow.spec.ts`, `bun run typecheck` and `bun run validate`; verify exact and historical routing plus corrupt and missing staged engine cases."
  - "Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate. Require no npm release and no propagated runner bump from this Preview-only change, with no lifecycle transition or ledger edits."
- shipped-in: `3f5e0fba6538`
- ledger: {"activeMs":223112,"agent":"gpt-6.2-sol","at":"2026-12-29T03:46:30.112Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-120bb48d-S1/keep-preview-engine-reuse-out-of-npm-package","wallMs":223112}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/prepare-npm-candidate.spec.ts,tools/scripts/ci/preview-sdk-workflow.spec.ts @1e4d121
- review-log: approved by gpt-6-luna — verified at 3f5e0fba6538, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 2/2: (1) Both specified test files passed 20 tests and 88 assertions; typecheck and validate exited 0. Focused workflow cases cover exact, historical, bad checksum, occ… (2) Ran `bun tools/scripts/release/engine/plan.script.ts --target=687716b63dc784e644c39eff7a7be93db2d98a21 --json` on the exact integrated candidate. It reported t… — Independent exact review passed the focused Preview workflow/npm tests, typecheck, validation, and exact Release Engine plan. Ordinary/historical npm preparation remains on the existing script; only an exact same-revision Preview job selects the staged-engine adapter, whose digest and file guards are covered by focused cases.

## acceptance

- Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/ci/preview-sdk-workflow.spec.ts`, `bun run typecheck` and `bun run validate`; verify exact and historical routing plus corrupt and missing staged engine cases.
- Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate. Require no npm release and no propagated runner bump from this Preview-only change, with no lifecycle transition or ledger edits.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T03:37:08.246Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-120bb48d-all/work"}
