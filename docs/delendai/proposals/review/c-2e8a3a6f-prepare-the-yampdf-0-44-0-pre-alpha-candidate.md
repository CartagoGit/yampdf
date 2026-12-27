---
id: c-2e8a3a6f
title: "Prepare the YamPdf 0.44.0 pre-alpha candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T18:18:44.230Z
---

# c-2e8a3a6f — Prepare the YamPdf 0.44.0 pre-alpha candidate

## goal

Generate the exact versioned pre-alpha release candidate for the integrated native SDK qualification, Downloads evidence and dependency refresh.

## why

Release planning is read-only. Promotion requires the mechanically generated manifest and changelogs to be committed and certified on the exact develop SHA.

## non-goals

- No lifecycle promotion to alpha or stable.
- No public registry writes from this preparation.
- No new or replaced release assets.

## slices

- global_gate: none

### S1 — Generate and certify the 0.44.0 pre-alpha candidate
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `composer.json`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `libs/native/engine-process.helper.ts`
- **Gate**: type
- **Decisions**: Use the deterministic Release Engine from the existing 0.43.0 tag. Keep the pre-alpha stage, independent component versions, all recorded public receipts, and deferred registry channels. Promotion consumes only exact hosted certification of the generated versioned head.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json`; verify the planned project and component versions, identical historical publication ledger evidence and a second run with zero changes."
  - "Run `bun run validate` and `bun tools/scripts/ci/rust-all-targets.script.ts` on the generated candidate, then observe the exact hosted certification before any promotion."
- shipped-in: `30351a0c1d7a`
- ledger: {"activeMs":429334,"agent":"gpt-6.2-sol","at":"2026-12-27T18:28:19.334Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-2e8a3a6f-S1/prepare-0-44-0","wallMs":429334}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json`; verify the planned project and component versions, identical historical publication ledger evidence and a second run with zero changes.
- Run `bun run validate` and `bun tools/scripts/ci/rust-all-targets.script.ts` on the generated candidate, then observe the exact hosted certification before any promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T18:18:50.728Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2e8a3a6f-all/work"}
