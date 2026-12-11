---
id: x-1c611ac3
title: "Make the concurrent Preview image-import proof deterministic"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T16:38:54.348Z
---

# x-1c611ac3 — Make the concurrent Preview image-import proof deterministic

## goal

Prove both browser tabs enter their busy state during concurrent imports and keep every image in the shared archive.

## why

The exact S4-S6 regression run at 369d7e1b timed out waiting for the two file inputs to be disabled. The original test released both asynchronous reads automatically before observing that state. Explicitly control the boundary at which the test releases the two reads.

## non-goals

- Keep the Preview product, Web Locks persistence flow, actual PNG inputs and shared archive assertions as they are.

## slices

- global_gate: none

### S1 — Observe both busy inputs before releasing the two real image reads
- **Status**: pending
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Hold each tab’s own synthetic PNG read behind a test gate. Verify both file inputs are disabled, release both reads, and confirm the stored archive names and alias uniqueness after concurrent persistence.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'concurrent image imports from two tabs' --timeout 60000 --bail` verifies the two live tabs, busy-state observations and exact merged local archive on repeated runs."
  - "`bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @85f9cb8
- ledger: {"activeMs":48328,"agent":"gpt-6.2-sol","at":"2026-12-11T16:45:50.328Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1c611ac3-S1/gate-concurrent-tab-media-reads","wallMs":48328}
- shipped-in: `1bbad996c2d4`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'concurrent image imports from two tabs' --timeout 60000 --bail` verifies the two live tabs, busy-state observations and exact merged local archive on repeated runs.
- `bun run typecheck` and `bun run validate` exit zero.
