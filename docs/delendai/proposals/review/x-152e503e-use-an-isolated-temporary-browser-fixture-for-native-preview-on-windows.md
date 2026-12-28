---
id: x-152e503e
title: "Use an isolated temporary browser fixture for native Preview on Windows"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:54:46.503Z
---

# x-152e503e — Use an isolated temporary browser fixture for native Preview on Windows

## goal

Restore the hosted Windows x64 sandboxed Preview PDF proof by giving its test browser a disposable profile in the OS temporary directory.

## why

The test harness applies the POSIX repository cache ownership check to Windows, where Bun does not expose equivalent UID and mode data. Hosted runs fail before launching the browser.

## non-goals

- Do not weaken shared repository cache ownership checks, Chromium sandboxing, or native package admission.

## slices

- global_gate: none

### S1 — Use a uniquely created, process-owned Windows test profile
- **Status**: review
- **Files**: `apps/preview/tests/devtools-browser.helper.ts`
- **Gate**: none
- **Decisions**: Continue using the owned repository fixture on POSIX. On Windows, use an exclusively created OS temporary directory and identity-checked disposal from the existing browser lifecycle.
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Scenario: The hosted native Windows Preview proof renders its PDF with the sandbox enabled after the browser creates a profile in the OS temporary directory."
- shipped-in: `c91de32aec68`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Scenario: The hosted native Windows Preview proof renders its PDF with the sandbox enabled after the browser creates a profile in the OS temporary directory.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":181000,"agent":"gpt-6.2-sol","at":"2026-12-28T00:54:55.262Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-152e503e-all/windows-native-preview-fixture","wallMs":181000}
