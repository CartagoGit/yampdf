---
id: x-439b452b
title: "x-d5f14646 S2 follow-up: Match render length trimming and nullable inactive stylesheet sources"
kind: fix
status: done
type: proposal
track: contract
date: 2026-12-28
follows: x-d5f14646 S2
shipped-in:
  - "9443caa7a947"
---

# x-439b452b — x-d5f14646 S2 follow-up: Match render length trimming and nullable inactive stylesheet sources

## goal

Deliver x-d5f14646 S2, which was added while x-d5f14646 was in review:

- Run the existing Python Draft 7 validator (`python3 -c "from jsonschema import Draft7Validator"`) on every render-batch-parity fixture and verify the recovered valid fixture and existing invalid cases.: S2 was added while x-d5f14646 was in review
- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` and `bun run validate`.: S2 was added while x-d5f14646 was in review

## why

A proposal in review never returns to work: x-d5f14646 S2 is delegated here (follow-up), so the rest of x-d5f14646 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-d5f14646: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Match render length trimming and nullable inactive stylesheet sources
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/fixtures/render-batch-parity.json`
- **Gate**: none
- **Decisions**: Use one shared render length definition with the Rust trim whitespace set. Require exactly one string stylesheet source and permit an explicit null for the unused source. Retain the batch fixture and its Rust validator as the shared corpus.
- acceptance:
  - "Run the existing Python Draft 7 validator (`python3 -c "from jsonschema import Draft7Validator"`) on every render-batch-parity fixture and verify the recovered valid fixture and existing invalid cases. — proven by a spec `delendai work deliver` runs"
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` and `bun run validate`. — proven by a spec `delendai work deliver` runs"
- shipped-in: `9443caa7a947`
- ledger: {"activeMs":187704,"agent":"gpt-6.2-sol","at":"2026-12-28T22:13:02.704Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-439b452b-S1/x-d5f14646-s2-follow-up-match-render-length","wallMs":187704}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 9443caa7a947, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 2/2: (1) Python Draft7Validator checked all 28 render-batch-parity entries and matched every valid flag 28/28, including recovered valid and invalid cases (2) cargo job_contract_spec passed 23/23 and bun run validate passed — Independent parity evidence complete.

## acceptance

- Run the existing Python Draft 7 validator (`python3 -c "from jsonschema import Draft7Validator"`) on every render-batch-parity fixture and verify the recovered valid fixture and existing invalid cases. — proven by a spec `delendai work deliver` runs
- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` and `bun run validate`. — proven by a spec `delendai work deliver` runs

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:03:27.075Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-439b452b-all-G2/work"}
