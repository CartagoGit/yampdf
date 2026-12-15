---
id: f-7ce50c5f
title: "f-70be4c88 S2 follow-up: Discover bindings, SDK languages and code examples from package-owned descriptors"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-70be4c88 S2
shipped-in:
  - "ecc9b50e63bb"
---

# f-7ce50c5f — f-70be4c88 S2 follow-up: Discover bindings, SDK languages and code examples from package-owned descriptors

## goal

Meet the criteria mai-code-2-flash found unmet in f-70be4c88 S2:

- `bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 and compiles core operations plus every binding capability descriptor in bindings/ into one deterministic catalog.: The command passes on current G15 (12 operations, 10 languages, deterministic catalog), but candidate 598e13ca declares renamed bindings/ paths and is therefore a stale snapshot; approval evidence cannot remain verifiable for the declared file set.

## why

The review of f-70be4c88 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-70be4c88: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Discover bindings, SDK languages and code examples from package-owned descriptors
- **Status**: done
- **Files**: `new:libs/capabilities/capability-compiler.service.ts`, `new:libs/capabilities/capability.model.ts`, `new:product/yampdf/bindings/capability.schema.json`, `new:product/yampdf/bindings/c/capability.json`, `new:product/yampdf/bindings/ts/capability.json`, `new:product/yampdf/bindings/python/capability.json`, `new:product/yampdf/bindings/php/capability.json`, `new:tools/scripts/capabilities/compile-capabilities.script.ts`, `new:tools/scripts/capabilities/capabilities.spec.ts`, `product/yampdf/bindings/README.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 and compiles core operations plus every binding capability descriptor in bindings/ into one deterministic catalog. — proven by tools/scripts/capabilities/capabilities.spec.ts"
- shipped-in: `ecc9b50e63bb`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ecc9b50e63bb, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) compile-capabilities --check exited 0 with deterministic catalog hash 6c8cd69d...; capabilities.spec.ts passed 8/8 with 38 assertions, covering descriptor disc… — Independent gpt-5.6-luna review in G51. Exact relocation source ecc9b50e63bb reviewed against current descriptor paths. Compile check, deterministic spec and validate all passed; no release write or certification claim.

## acceptance

- `bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 and compiles core operations plus every binding capability descriptor in bindings/ into one deterministic catalog.
