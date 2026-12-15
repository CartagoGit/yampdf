---
id: f-c79758d8
title: "f-70be4c88 S1 follow-up: Compile and expose the core operation capability catalog"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-70be4c88 S1
shipped-in:
  - "658a4dd0526b"
---

# f-c79758d8 — f-70be4c88 S1 follow-up: Compile and expose the core operation capability catalog

## goal

Meet the criteria mai-code-2-flash found unmet in f-70be4c88 S1:

- `bun run validate` exits 0 and capability schema, registry, job schema and worker tests agree.: validate PASS and all specs green, but the slice snapshot does not agree with the tree: its declared Files still list core/contract/capabilities.schema.json, core/contract/capability.registry.json, core/src/contract/capability_registry.rs, core/src/contract/mod.rs, core/src/transport/worker_service.rs, core/tests/capability_catalog_spec.rs and core/tests/worker_capabilities_spec.rs, which were renamed under product/yampdf/core by f08ddf35249b; amend Files to the paths as they stand

## why

The review of f-70be4c88 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-70be4c88: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Compile and expose the core operation capability catalog
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `new:product/yampdf/core/contract/capabilities.schema.json`, `new:product/yampdf/core/contract/capability.registry.json`, `new:product/yampdf/core/src/contract/capability_registry.rs`, `product/yampdf/core/src/contract/mod.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/capability_catalog_spec.rs`, `new:product/yampdf/core/tests/worker_capabilities_spec.rs`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 and capability schema, registry, job schema and worker tests agree. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":130672,"agent":"gpt-6-luna","at":"2026-12-15T16:53:28.672Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-c79758d8-S1/align-capability-source-validation","wallMs":130672}
- shipped-in: `658a4dd0526b`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 658a4dd0526b, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed; focused capability_catalog_spec and worker_capabilities_spec passed 8/8 Rust tests, agreeing on job schema/catalog sources and worker … — Independent gpt-5.6-luna review in G47. Exact source 658a4dd0526b reviewed; retained negative reproduction demonstrated the prior missing job source, positive delivery passed 5 catalog plus 3 worker tests, and fresh focused Rust tests passed 8/8. Approval scoped to f-c79758d8 S1; no release certification claim.

## acceptance

- `bun run validate` exits 0 and capability schema, registry, job schema and worker tests agree.
