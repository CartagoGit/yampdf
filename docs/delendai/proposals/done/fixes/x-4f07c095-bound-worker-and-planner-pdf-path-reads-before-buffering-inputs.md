---
id: x-4f07c095
title: "Bound worker and planner PDF path reads before buffering inputs"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:50:11.478Z
shipped-in:
  - "90e092d21335"
---

# x-4f07c095 — Bound worker and planner PDF path reads before buffering inputs

## goal

Reject nonregular inputs and enforce aggregate memory admission for path-based inspect, split, merge and compose.

## why

December 31 audit Y03 and Y10 found unbounded reads and divergent compose path diagnostics.

## non-goals

- Do not change the large file merge protocol or inline base64 contract.

## slices

- global_gate: none

### S1 — Share regular-file admission and compose diagnostics across both entry points
- **Status**: done
- **Files**: `product/yampdf/core/src/io/source_reader_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/tests/worker_types_spec.rs`
- **Gate**: type
- **Decisions**: Reuse the bounded binary reader and the aggregate decoded document budget for operations that materialize the entire input set.
- acceptance:
  - "Run `cargo test --locked --test worker_types_spec` for path types and resource limits."
  - "Run `bun run validate`."
- shipped-in: `90e092d21335`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 90e092d21335, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) cargo test --locked --test worker_types_spec passed 10/10, covering directories, invalid and missing path types, index diagnostics, and sparse files at and abo… (2) bun run validate exited 0; reviewed the shared bounded source reader and confirmed compose worker/planner path validation is unified. — Repeated the exact Cargo acceptance command in the review worktree: 10 pass, 0 fail. bun run validate: PASS. The supplied release-0.70.0 proof logs also show the focused worker unit tests (2/2), contract tests (2/2), and worker_types_spec final suite (10/10) passing.

## acceptance

- Run `cargo test --locked --test worker_types_spec` for path types and resource limits.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":185253,"agent":"gpt-6.3-astra","at":"2026-12-31T07:50:15.808Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-4f07c095-all/pdf-source","wallMs":185253}
