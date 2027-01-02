---
id: x-4b701c72
title: "Bound the HTML and stylesheet sources accepted by the core renderer"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T11:10:30.198Z
shipped-in:
  - "cbeb65bf9aab"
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
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/io/mod.rs`, `new:product/yampdf/core/src/io/source_reader_service.rs`, `product/yampdf/core/tests/render_stage_structural_spec.rs`, `docs/planning/03-api-contract.md`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml render_source_budget` proves below-limit, exact-limit and rejected oversized inline and file inputs, cumulative stylesheet accounting, missing file and invalid UTF-8 behavior. Reuse an existing bounded-read primitive wherever its semantics match."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml stylesheet_snapshot` proves bounded compiler and CDP staging buffers, expansion/aggregate rejection before encoding, cleanup on failure and unchanged rendering for valid document-owned stylesheet references."
  - "`bun run validate` verifies that the documented and contract-visible limits are generated or checked from the same authoritative source."
- ledger: {"activeMs":975798,"agent":"gpt-6-luna","at":"2026-12-14T11:30:06.798Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-4b701c72-S1/bound-the-html-and-stylesheet-sources-accepted","wallMs":975798}
- shipped-in: `cbeb65bf9aab`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at cbeb65bf9aab, validate exit 0 and tests 124/124 claimed, no recorded run cited; acceptance 3/3: (1) Verified below-limit, exact-limit, oversized, cumulative stylesheet, missing-file, and invalid-UTF-8 behavior in the recorded 92/92 render-source/unit evidence… (2) Verified bounded compiler/CDP snapshot staging, expansion and aggregate rejection, private staged snapshots, valid document-owned stylesheet refs, and cleanup … (3) Verified bun run validate passed and the neutral schema, Rust contract, documentation, compiler, and CDP staging use the same authoritative render-source limit… — Approved S1 against shipped merge f773b1dbc083bf7258dd82baa5f403ff630b0193. Recorded evidence: 92/92 final-lib serial, 32/32 regression reviewed cargo, publish validate exit 0 and Rust all-target exit 0, plus the previous MAI correction review APPROVE. Execution inside the granted worktree was attempted but blocked by runtime worktree trust policy; verdict is based on the supplied evidence and merge/code inspection.

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml render_source_budget` proves below-limit, exact-limit and rejected oversized inline and file inputs, cumulative stylesheet accounting, missing file and invalid UTF-8 behavior. Reuse an existing bounded-read primitive wherever its semantics match.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml stylesheet_snapshot` proves bounded compiler and CDP staging buffers, expansion/aggregate rejection before encoding, cleanup on failure and unchanged rendering for valid document-owned stylesheet references.
- `bun run validate` verifies that the documented and contract-visible limits are generated or checked from the same authoritative source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T11:10:37.265Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-4b701c72-all-G2/work"}
