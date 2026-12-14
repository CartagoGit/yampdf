---
id: x-4b701c72
title: "Bound the HTML and stylesheet sources accepted by the core renderer"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T11:10:30.198Z
---

# x-4b701c72 — Bound the HTML and stylesheet sources accepted by the core renderer

## goal

Apply a documented, shared source budget before staging HTML or stylesheet text, compiling styles, and materializing stylesheet snapshots for Chromium.

## why

The core still reads file-backed HTML and a stylesheet path through read_to_string, and allocates an entire staged resource before its CDP Base64 response. Per-file CSS staging limits do not bound every entry point or aggregate source work. SDKs should inherit the same core limits without local clones.

## non-goals

- Change supported stylesheet languages, valid document geometry, or the renderer network policy.
- Advertise process-wide memory guarantees from source-size budgets.
- Introduce a second limit for the same resource in each binding.

## slices

- global_gate: none

### S1 — Apply one source budget to inline, file-backed, compiled and served content
- **Status**: review
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/io/mod.rs`, `new:product/yampdf/core/src/io/source_reader_service.rs`, `product/yampdf/core/tests/render_stage_structural_spec.rs`, `docs/planning/03-api-contract.md`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml render_source_budget` proves below-limit, exact-limit and rejected oversized inline and file inputs, cumulative stylesheet accounting, missing file and invalid UTF-8 behavior. Reuse an existing bounded-read primitive wherever its semantics match."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml stylesheet_snapshot` proves bounded compiler and CDP staging buffers, expansion/aggregate rejection before encoding, cleanup on failure and unchanged rendering for valid document-owned stylesheet references."
  - "`bun run validate` verifies that the documented and contract-visible limits are generated or checked from the same authoritative source."
- ledger: {"activeMs":975798,"agent":"gpt-6-luna","at":"2026-12-14T11:30:06.798Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-4b701c72-S1/bound-the-html-and-stylesheet-sources-accepted","wallMs":975798}
- shipped-in: `cbeb65bf9aab`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml render_source_budget` proves below-limit, exact-limit and rejected oversized inline and file inputs, cumulative stylesheet accounting, missing file and invalid UTF-8 behavior. Reuse an existing bounded-read primitive wherever its semantics match.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml stylesheet_snapshot` proves bounded compiler and CDP staging buffers, expansion/aggregate rejection before encoding, cleanup on failure and unchanged rendering for valid document-owned stylesheet references.
- `bun run validate` verifies that the documented and contract-visible limits are generated or checked from the same authoritative source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T11:10:37.265Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-4b701c72-all-G2/work"}
