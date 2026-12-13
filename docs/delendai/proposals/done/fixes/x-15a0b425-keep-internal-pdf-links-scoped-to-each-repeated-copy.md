---
id: x-15a0b425
title: "Keep internal PDF links scoped to each repeated copy"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:02:13.313Z
shipped-in:
  - "8284ba8e764b2d4e78e1887dcb2f1e39c4ec530b"
---

# x-15a0b425 — Keep internal PDF links scoped to each repeated copy

## goal

Preserve supported internal page links and annotation ownership on both buffered and file-backed repetition, with any unsupported destination reported explicitly.

## why

The current checked-in worker and pinned Chromium produced a two-page source with a working /details link from page 1 to 2. Buffered repeat produced four pages but its page 1 and page 3 share one annotation object and both links are dead because the output catalog lost the named destination. Source lookup also shows page objects are cloned without per-copy annotation remapping.

## non-goals

- Duplicate shared resources, content streams or entire original documents per copy
- Treat remote actions or arbitrary interactive forms as supported PDF navigation

## slices

- global_gate: none

### S1 — Reuse annotation remapping across buffered and file-backed repeat
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/large_repeat_service.rs`, `product/yampdf/core/tests/large_repeat_spec.rs`, `new:product/yampdf/core/src/pdf/pdf_service/repeat_link_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Prepare page-local link templates once using the existing source page slots. Resolve legacy destination names and nested name-tree strings, normalize valid view parameters and bind each link to the corresponding output page in its own copy. Keep bounded file allocation, shared PDF resources and the existing file-backed staging and publication path. Preserve the file-backed simple-annotation policy and buffered compatibility for unrelated annotation subtypes and external actions. Reject broken local targets and unsupported local action chains with typed errors before publication. Load the source name tree at most once and cap its total nodes, entries and aggregate key bytes, plus each searched name length. Fail before publishing a PDF when a destination index exceeds a limit.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test repeat_spec --test large_repeat_spec -- --test-threads=1` proves legacy Name and nested name-tree String destinations, explicit indirect arrays, preserved destination coordinates and URI actions, per-copy targets on active pages 2 and 4, annotation ownership and resource sharing. Missing, cyclic and orphan destinations return typed errors; file-backed failure preserves a pre-existing output and removes scratch files. Cumulative limit fixtures exercise node count, entry count and both aggregate and per-name bytes. A 32,769-entry valid tree preserves same-copy links across 128 copies in both output modes."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test worker_contract_spec worker_repeat_keeps_chromium_named_links_inside_each_copy -- --exact` renders Chromium HTML with a local anchor through both worker repeat routes and verifies distinct annotation objects, owners, and live targets in each copy."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":505401,"agent":"gpt-6.2-sol","at":"2026-12-13T11:12:47.401Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-15a0b425-S1/keep-internal-pdf-links-scoped-to-each-repeated","wallMs":505401}
- shipped-in: `bbf5d0e2fe27`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8284ba8e764b, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 3/3: (1) Ran it once in the review worktree (real release target + real engine copy, warm ensure pinned): exit 0 — large_repeat_spec 11 passed / 0 failed (1 ignored) an… (2) Ran it once in the review worktree: exit 0, 1 passed / 0 failed (17 filtered out), 3.18s, real Chromium engine. (3) Ran it once in the review worktree: exit 0, validate PASS. — delivered tree reviewed: pdf_service maps source slots once with duplicate-page rejection, new repeat_link_service resolves legacy Name / nested name-tree String destinations with bounded caps, BufferedRepeatAnnotation separates per-copy Link templates from shared objects; 21 rust tests green + validate PASS

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test repeat_spec --test large_repeat_spec -- --test-threads=1` proves legacy Name and nested name-tree String destinations, explicit indirect arrays, preserved destination coordinates and URI actions, per-copy targets on active pages 2 and 4, annotation ownership and resource sharing. Missing, cyclic and orphan destinations return typed errors; file-backed failure preserves a pre-existing output and removes scratch files. Cumulative limit fixtures exercise node count, entry count and both aggregate and per-name bytes. A 32,769-entry valid tree preserves same-copy links across 128 copies in both output modes.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test worker_contract_spec worker_repeat_keeps_chromium_named_links_inside_each_copy -- --exact` renders Chromium HTML with a local anchor through both worker repeat routes and verifies distinct annotation objects, owners, and live targets in each copy.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:02:18.173Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-15a0b425-all/work"}
