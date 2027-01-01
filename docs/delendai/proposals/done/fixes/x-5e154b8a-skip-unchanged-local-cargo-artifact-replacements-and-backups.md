---
id: x-5e154b8a
title: "Skip unchanged local Cargo artifact replacements and backups"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T15:34:47.776Z
shipped-in:
  - "0976fa1e9da0"
---

# x-5e154b8a — Skip unchanged local Cargo artifact replacements and backups

## goal

Avoid redundant staging while preserving validation, bounded memory and transactional restoration of changed artifacts.

## why

Repeated local publication stages both a previous and a next copy of every artifact even when the bytes and modes match, amplifying writes on WSL.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Compare outputs in bounded chunks before staging replacements
- **Status**: done
- **DependsOn**: [r-869cd491, x-f1f33fde]
- **Files**: `tools/scripts/rust/cargo-cache.service.ts`, `tools/scripts/rust/cargo-cache.spec.ts`
- **Gate**: type
- **Decisions**: Check actual bytes and file modes. Preserve rollback for changed outputs and reject non-regular files.
- acceptance:
  - "Run bun test tools/scripts/rust/cargo-cache.spec.ts including unchanged, changed and failed publication."
- shipped-in: `0976fa1e9da0`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 0976fa1e9da0, validate exit 0 and tests 6/7 claimed, no recorded run cited; acceptance 1/1: (1) `bun test tools/scripts/rust/cargo-cache.spec.ts` passes 6, skips 1, fails 0; repeated publication preserves unchanged bytes/permissions, changed outputs are r… — Inspected shipped diff: byte comparisons are bounded to 128 KiB chunks, mode and file type are checked, and only changed artifacts are staged/backed up. Lightweight suite passes; expected offline-toolbox case is skipped.

## acceptance

- Run bun test tools/scripts/rust/cargo-cache.spec.ts including unchanged, changed and failed publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":167118,"agent":"gpt-6.3-astra","at":"2026-12-30T15:34:53.192Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5e154b8a-all/cargo-writes","wallMs":2107118}
