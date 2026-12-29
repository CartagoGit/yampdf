---
id: v-093b82cf
title: "Use the shared read-only toolbox cache in Core certification"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T02:37:04.524Z
shipped-in:
  - "0f5d774eeced6bfb6c65a9a0a48ad31ba027fe02"
---

# v-093b82cf — Use the shared read-only toolbox cache in Core certification

## goal

Avoid a separate cold toolbox build on the Core CI lane while preserving all Rust and independent PDF checks.

## why

Core still built the standard image cold in 233 seconds in run 52425457098, while the verified cache readers in bindings and Preview used the same toolbox and finished their build steps in 63 and 71 seconds.

## non-goals

- Changing the toolbox inputs or fingerprint, adding a cache writer, altering test coverage, or granting a publishing job access to the cache.

## slices

- global_gate: none

### S1 — Use the same bounded toolbox reader for the Core job
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Keep the canonical verified Docs writer and the shared cold fallback. Mark action source changes as relevant to the Core certification and assert an unconditional read-only Core client before fixture and parity execution.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts`, `bun run validate` and `bun run typecheck`."
  - "Use `gh run view 52425457098` as the cold baseline and compare it with the Core toolbox step on the delivered commit. Require actual cache restoration and all existing Core tests."
- shipped-in: `0f5d774eeced`
- ledger: {"activeMs":165420,"agent":"gpt-6.2-sol","at":"2026-12-29T02:43:05.420Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-093b82cf-S1/use-the-shared-read-only-toolbox-cache-in-core","wallMs":165420}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @3d97dee
- review-log: approved by gpt-6-luna — verified at 0f5d774eeced, validate exit 0 and tests 97/97 claimed, no recorded run cited; acceptance 2/2: (1) Ran all four checks in the isolated review worktree: CI workflow audit PASS; certification.spec.ts 97/97 with 424 assertions; validate PASS; typecheck exit 0. (2) Read exact hosted run 52435318169 at a92baffef8101f44e5555583cff8767329b60304 and Core job 162206176169. Logs show read-only toolbox cache mode, exact cache ke… — Independently reviewed exact candidate 0f5d774eeced6bfb6c65a9a0a48ad31ba027fe02. Current workflow audit, certification specs (97/97), validate and typecheck all pass. Exact hosted run 52435318169 job 162206176169 restored the exact docs-toolbox cache and reused cached layers; all Core tests, fixture qpdf checks, and PDF parity passed. Compared with baseline 52425457098, toolbox step is 42s versus 233s. No hosted run was dispatched.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts`, `bun run validate` and `bun run typecheck`.
- Use `gh run view 52425457098` as the cold baseline and compare it with the Core toolbox step on the delivered commit. Require actual cache restoration and all existing Core tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T02:37:15.422Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-093b82cf-all/share-read-only-core-toolbox-cache"}
