---
id: f-963f84bf
title: "f-54ae881d S1 follow-up: Add bounded catalog inventory to the inspect contract"
kind: feat
status: done
type: proposal
track: core
date: 2026-12-15
follows: f-54ae881d S1
shipped-in:
  - "097f9c5dd9715bb39e944f2be81b3fc1b30ffb71"
---

# f-963f84bf — f-54ae881d S1 follow-up: Add bounded catalog inventory to the inspect contract

## goal

Meet the criteria mai-code-2-flash found unmet in f-54ae881d S1:

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs: Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs — unmet: the literal filter selects 3 passed catalog integration tests, but the fixtures do not prove the documented traits. The 300 leading Null roots trigger the 256-node entry cap before references, cycle, or nested depth are reached; the metadata fixture has 80+ entries and an oversized key that may be after the 64-entry cutoff, with no oversized value or distinct exact-4096 control. Catalog /Names and /PageLabels are tested only with leaf arrays (no nested name or number trees); the embedded-files fixture contains a name plus an empty dictionary and no extracted content assertion or descriptor payload test; bookmark resolution is proven only for the one leaf Dest fixture, while the First/Second outline fixture still has the linked Next title and a resolved page; no nested destination/name tree proof exists. The 64-node and 4096-byte limits are not actually accepted by the claimed exercises because the relevant probes are cutoff/preparatory or absent.

## why

The review of f-54ae881d S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-54ae881d: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Add bounded catalog inventory to the inspect contract
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/inspect_catalog_spec.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":1245186,"agent":"gpt-5.6-luna","at":"2026-12-15T08:29:59.186Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-963f84bf-S1/f-54ae881d-s1-follow-up-add-bounded-catalog","wallMs":1245186}
- shipped-in: `ca0810e52c42`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 097f9c5dd971, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 1/1: (1) Live at 097f9c5dd9715bb39e944f2be81b3fc1b30ffb71: 6/6 inspect_catalog tests passed; bun run typecheck passed; bun run validate passed. First-parent delta is li… — Verified at 097f9c5dd971, gate exit 0, 6/6 tests — Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs — proven by a spec `delendai work deliver` runs: Live at 097f9c5dd9715bb39e944f2be81b3fc1b30ffb71: 6/6 inspect_catalog tests passed; bun run typecheck passed; bun run validate passed. First-parent delta is limited to t…

## acceptance

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs
