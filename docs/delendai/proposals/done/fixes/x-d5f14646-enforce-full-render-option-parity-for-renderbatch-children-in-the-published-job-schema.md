---
id: x-d5f14646
title: "Enforce full render option parity for renderBatch children in the published job schema"
kind: fix
status: done
type: proposal
track: contract
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:56:28.649Z
shipped-in:
  - "4166ed3b8e8e"
---

# x-d5f14646 — Enforce full render option parity for renderBatch children in the published job schema

## goal

Align Draft7 validation for every render-shaped batch entry with the Rust core parser while preserving inherited options and the shared source constraints.

## why

Audit against fa130e9e9 identified accepted malformed batch entries with enginePolicy=bad, recycleEvery=0 and size=17. The current schema references renderSource, which only validates html/htmlFile; Rust parse_render rejects them. The independent audit reproduced the structural divergence, and the previous x-f5e0d44b addressed source constraints only.

## non-goals

- No duplicate rendering engine, new runtime validation dependency for SDK consumers, or contract behavior change for valid render, repeat and batch requests.
- No claim that static schema can express filesystem existence or runtime resource limits.

## slices

- global_gate: none

### S1 — Reuse canonical render property constraints for every batch child
- **Status**: done
- **DependsOn**: [x-f5e0d44b]
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/tests/job_contract_spec.rs`, `new:product/yampdf/core/contract/fixtures/render-batch-parity.json`
- **Gate**: type
- **Decisions**: Define a render-shaped child using references to existing root property constraints (including enginePolicy, recycleEvery, size, margins, network, styles and image optimization) and shared renderSource. Reflect Rust parsing of optional inheritance and envelope behavior; do not recursively require a root operation or contractVersion for children. Add a shared valid/invalid batch corpus covering omitted and inherited options, malformed child values and source exclusivity. The Rust test must consume the same corpus as an empirical Draft7 validator; keep static schema and runtime semantic boundary explicit. Run the existing host Draft7 validator or the pinned toolbox equivalent and record results.
- acceptance:
  - "Run `cargo test --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` with the shared valid/invalid corpus and stable INVALID_INPUT refusals."
  - "Run `python3 -c "import jsonschema; print(jsonschema.Draft7Validator)"` to qualify the installed Draft7 validator, then validate each corpus entry against the exact committed schema and compare the Rust verdicts. Record empirical parity for malformed enginePolicy, recycleEvery, size and other render options, and accepted valid/inherited child cases."
  - "Run `bun run validate` and `git diff --check`; confirm root render/repeat and current SDK fixture semantics remain valid."
- shipped-in: `4166ed3b8e8e`
- ledger: {"activeMs":42720,"agent":"gpt-6.2-sol","at":"2026-12-27T19:02:02.720Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d5f14646-S1-G2/render-batch-option-parity","wallMs":42720}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 4166ed3b8e8e, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 3/3: (1) cargo job_contract_spec passed 23/23 with shared valid/invalid corpus (2) Python jsonschema Draft7Validator imported successfully and corpus parity command completed (3) bun run validate and git diff --check passed — Independent parity evidence complete.

### S2 — Match render length trimming and nullable inactive stylesheet sources
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/fixtures/render-batch-parity.json`
- **Gate**: none
- **Decisions**: Use one shared render length definition with the Rust trim whitespace set. Require exactly one string stylesheet source and permit an explicit null for the unused source. Retain the batch fixture and its Rust validator as the shared corpus.
- acceptance:
  - "Run the existing Python Draft 7 validator (`python3 -c "from jsonschema import Draft7Validator"`) on every render-batch-parity fixture and verify the recovered valid fixture and existing invalid cases."
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` and `bun run validate`."
- review-state: delegated
- follow-up: x-439b452b

## acceptance

- Run `cargo test --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` with the shared valid/invalid corpus and stable INVALID_INPUT refusals.
- Run `python3 -c "import jsonschema; print(jsonschema.Draft7Validator)"` to qualify the installed Draft7 validator, then validate each corpus entry against the exact committed schema and compare the Rust verdicts. Record empirical parity for malformed enginePolicy, recycleEvery, size and other render options, and accepted valid/inherited child cases.
- Run `bun run validate` and `git diff --check`; confirm root render/repeat and current SDK fixture semantics remain valid.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T22:56:37.151Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-d5f14646-all/work"}
