---
id: x-7c4f9a21
title: "Prebuild the native worker for clean capability E2E entry"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T10:09:52.403Z
shipped-in:
  - "b0a53df64b0a"
---

# x-7c4f9a21 — Prebuild the native worker for clean capability E2E entry

## goal

Make capability browser E2E deterministic on clean worktrees by preparing the native worker before the Preview server hook timeout.

## why

A fresh capability E2E worktree has no native worker; createPreviewServer cold-builds it inside a 5-second beforeAll hook. The build took 1m26s and caused a false timeout before assertions. After explicit preparation the exact test passed 6/6 with 81 assertions across 1440x900, 1280x640 and 390x844.

## non-goals

- Change Preview production behavior
- Increase arbitrary browser assertion timeouts
- Change capability geometry assertions

## slices

- global_gate: none

### S1 — Prepare the native worker before capability browser hooks
- **Status**: done
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "bun test apps/preview/tests/capabilities.spec.ts --bail passes from a clean entry with the worker absent and passes again with the worker already present"
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` records worker preparation separately from browser hook/assertion phases and leaves no owned browser process"
  - "`bunx tsc --noEmit` and `bun run validate` pass"
- shipped-in: `b0a53df64b0a`
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @5e5cbf8
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @5e5cbf8
- ledger: {"activeMs":388643,"agent":"gpt-5.6-luna","at":"2026-12-14T10:16:26.643Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-7c4f9a21-all/capability-worker-fixture","wallMs":388643}
- ledger: {"activeMs":107842,"agent":"gpt-5.6-luna","at":"2026-12-14T10:25:19.842Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-7c4f9a21-S1/prebuild-the-native-worker-for-clean-capability","wallMs":107842}
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @5e5cbf8
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @5e5cbf8
- review-log: approved by mai-code-2-flash — verified at b0a53df64b0a, validate exit 0 and tests 12/12 claimed, no recorded run cited; acceptance 3/3: (1) Ran the exact command TWICE in the review worktree (mai-code-2-flash-batch-all-g55). RUN1 with the worker ABSENT (verified `ls product/yampdf/core/target/relea… (2) Phase separation is structural in the delivered spec (apps/preview/tests/capabilities.spec.ts): line15 comment "Prepare the native fixture before Bun enters th… (3) Both ran exactly as declared in the same worktree: bunx tsc --noEmit exit 0; bun run validate exit 0 with verdict "validate: PASS". — All gates executed verbatim in the review worktree at the tree containing delivery b0a53df64b0a (ancestor of HEAD): two full green spec runs (12 passing tests total), phase-separation evidence above, zero owned-browser leak, tsc0, validate PASS. Non-goals hold: only apps/preview/tests/capabilities.spec.ts changed — test orchestration only, no product behavior.

## acceptance

- bun test apps/preview/tests/capabilities.spec.ts --bail passes from a clean entry with the worker absent and passes again with the worker already present
- `bun test apps/preview/tests/capabilities.spec.ts --bail` records worker preparation separately from browser hook/assertion phases and leaves no owned browser process
- `bunx tsc --noEmit` and `bun run validate` pass

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T10:09:58.556Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-7c4f9a21-all/capability-worker-fixture"}
