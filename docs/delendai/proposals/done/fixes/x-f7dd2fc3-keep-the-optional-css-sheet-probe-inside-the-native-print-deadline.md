---
id: x-f7dd2fc3
title: "Keep the optional CSS sheet probe inside the native print deadline"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T08:22:06.605Z
shipped-in:
  - "064312cba613"
---

# x-f7dd2fc3 — Keep the optional CSS sheet probe inside the native print deadline

## goal

Ensure that probing CSS dimensions cannot grant a second timeout to Page.printToPDF.

## why

December 31 audit N04. The optional probe swallowed timeouts and print then allocated a fresh timeout.

## non-goals

- Do not change physical page geometry or the public timeout option.

## slices

- global_gate: none

### S1 — Share one deadline between CSS evaluation and PDF output
- **Status**: done
- **DependsOn**: [x-4e265d3f]
- **Files**: `product/yampdf/core/src/render/render_service.rs`
- **Gate**: type
- **Decisions**: Only a rejected optional command may fall back to printing. Preserve transport failures and check the remaining time before writing.
- acceptance:
  - "Run `cargo test --locked --lib render_service` from the Core crate with expired probe, rejected command and successful fallback coverage."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `064312cba613`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 064312cba613, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 2/2: (1) cargo test --offline --locked --lib render_service passed 11/11, including one shared sheet-probe/print deadline, preserving the measurement, optional protocol… (2) bun run validate passed and git diff --check 064312cba613^ 064312cba613 exited 0. — Ran the requested test offline with CARGO_TARGET_DIR=~/_projects/yampdf/product/yampdf/core/target: 11 pass, 0 fail. The supplied probe-budget-rust.log independently records the same 11 passing render_service tests. validate: PASS; commit diff check clean.

## acceptance

- Run `cargo test --locked --lib render_service` from the Core crate with expired probe, rejected command and successful fallback coverage.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":101011,"agent":"gpt-6.3-astra","at":"2026-12-31T08:22:13.127Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f7dd2fc3-all/probe-budget","wallMs":101011}
