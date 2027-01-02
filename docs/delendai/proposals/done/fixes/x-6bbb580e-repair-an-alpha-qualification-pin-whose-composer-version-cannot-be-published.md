---
id: x-6bbb580e
title: "Repair an alpha qualification pin whose Composer version cannot be published"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:18:21.188Z
shipped-in:
  - "1dd818daf1e0a0d291c1a748f03a1f5437af8130"
---

# x-6bbb580e — Repair an alpha qualification pin whose Composer version cannot be published

## goal

Allow a strictly qualified pre-alpha repair of an immutable deferred Composer version and move the alpha qualification pin only when that certified repair is recorded.

## why

The pinned v0.58.0 ledger carries PHP 0.17.0 with composerAlias.status deferred. docs/distribution.md states an already recorded deferred PHP tag cannot gain its numeric alias. The current anti-churn planner blocks all ordinary pre-alpha successor plans, so this exact pin can never reach alpha without a narrow pre-alpha repair path. The current PHP archive can be prepared privately but cannot qualify the deferred public version.

## non-goals

- Publishing packages or changing publication authorization.
- Retagging PHP 0.17.0, bypassing installed default-render or alpha evidence, accepting an npm-only repair, or reopening ordinary pre-alpha release churn.

## slices

- global_gate: none

### S1 — Prepare, protect and record a qualified replacement for the deferred Composer lane
- **Status**: done
- **Files**: `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts`. Prove that only the exact pinned deferred Composer lane can start an isolated draft with a newer version, that published release admission requires exact default-render qualification and the numeric Composer tag, and that npm-only or mismatched repairs fail before tag mutation."
  - "Run `bun run typecheck` and `bun run validate`. Confirm that recording the qualified exact successor advances the pin atomically once, preserves normal retry and alpha checks, and blocks ordinary churn again after repair. Keep the current v0.58.0 checkpoint and registry scope intact."
- shipped-in: `0acf221dca9a`
- ledger: {"activeMs":676031,"agent":"gpt-6.2-sol","at":"2026-12-29T08:34:47.031Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-6bbb580e-S1/repair-an-alpha-qualification-pin-whose-composer","wallMs":676031}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts,tools/scripts/release/engine/tests/release_gates.spec.ts,tools/scripts/release/engine/tests/release-notes.spec.ts @3b46cb2
- review-log: approved by gpt-6-luna — verified at 1dd818daf1e0, validate exit 0 and tests 130/130 claimed, no recorded run cited; acceptance 2/2: (1) Executed the exact three-file command: 122 passed, 0 failed. Baseline verifies ordinary anti-churn and explicit private draft; release gate checks require one-… (2) Executed composer-alias-qualification.spec.ts: 8 passed, 0 failed, including the end-to-end deferred version -> exact proof -> annotated alias -> record pin mo… — Independent formal review on exact delivery merge 1dd818daf1e0a0d291c1a748f03a1f5437af8130.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts`. Prove that only the exact pinned deferred Composer lane can start an isolated draft with a newer version, that published release admission requires exact default-render qualification and the numeric Composer tag, and that npm-only or mismatched repairs fail before tag mutation.
- Run `bun run typecheck` and `bun run validate`. Confirm that recording the qualified exact successor advances the pin atomically once, preserves normal retry and alpha checks, and blocks ordinary churn again after repair. Keep the current v0.58.0 checkpoint and registry scope intact.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:18:35.484Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-6bbb580e-all/work"}
