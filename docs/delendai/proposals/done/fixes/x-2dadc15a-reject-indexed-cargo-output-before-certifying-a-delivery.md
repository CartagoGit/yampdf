---
id: x-2dadc15a
title: "Reject indexed Cargo output before certifying a delivery"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T06:51:34.188Z
shipped-in:
  - "3ff11e23d8f1adf16caf38845ab668604a4cd965"
---

# x-2dadc15a — Reject indexed Cargo output before certifying a delivery

## goal

Fail repository validation when the Rust build directory or a child artifact is present in the Git index.

## why

Collation delivery f-1b9464e8 S1 at 349eb15720a4 tracked an absolute self-referential product/yampdf/core/target symlink. Commit 4688e979fdf6 removes that link and changes only the relevant ignore entry. An independent Luna review confirmed the functional source is otherwise identical and qpdf --check exited zero on the six-page fixture. The unrelated indexed link made the historical delivery unusable under Cargo's normal target path even though its existing gate passed.

## non-goals

- Keep ignored local Cargo outputs and the existing Rust build commands available.

## slices

- global_gate: none

### S1 — Validate Cargo outputs with the existing Git index scan
- **Status**: done
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: Read the Git index once using nul-separated paths. Use the existing resolved product core path to refuse both the target entry itself and any tracked child. Preserve the existing tracked Python bytecode check and allow ignored files outside the index.
- acceptance:
  - "`bun run validate` exits zero with a clean index and ignored local build artifacts."
  - "`bun run validate` exits nonzero and names the tracked Cargo path when an isolated temporary Git index contains a target symlink and when it contains a target child."
- shipped-in: `3ff11e23d8f1`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 3ff11e23d8f1, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Ran bun run validate at a clean checkout with product/yampdf/core/target present locally; exit 0, no tracked Rust output. (2) Ran the existing isolated-index fixture script in after mode: target symlink exit 1 names product/yampdf/core/target; child exit 1 names product/yampdf/core/ta… — Independent Luna review: confirmed delivery scope is limited to the validator, and the index based guard rejects both tracked target forms while ignoring local output.

## acceptance

- `bun run validate` exits zero with a clean index and ignored local build artifacts.
- `bun run validate` exits nonzero and names the tracked Cargo path when an isolated temporary Git index contains a target symlink and when it contains a target child.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T06:51:39.358Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-2dadc15a-all-G8/work"}
