---
id: x-f82c7dcb
title: "Reject malformed inactive stylesheet sources in render jobs"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T08:32:38.704Z
shipped-in:
  - "5fa7bc1b8cb6"
---

# x-f82c7dcb — Reject malformed inactive stylesheet sources in render jobs

## goal

Keep the native parser aligned with the nullable mutually exclusive stylesheet sources in the public schema.

## why

December 31 audit Y08. A valid content string can hide a non-string file value, or conversely.

## non-goals

- Preserve null and absent inactive sources.

## slices

- global_gate: none

### S1 — Validate both source types before selecting a stylesheet
- **Status**: done
- **DependsOn**: [x-439b452b, x-d5f14646, f-2e452354]
- **Files**: `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/contract/fixtures/render-batch-parity.json`
- **Gate**: type
- **Decisions**: Reuse typed_field and the schema parity corpus for null and invalid inactive fields.
- acceptance:
  - "Run `cargo test --locked --test job_contract_spec` from Core with both invalid inactive source directions and nullable controls."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `5fa7bc1b8cb6`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 5fa7bc1b8cb6, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 2/2: (1) cargo job_contract_spec passed 23/23 with parity corpus and malformed inactive source coverage (2) bun run validate and git diff --check passed — Independent full parity evidence complete.

## acceptance

- Run `cargo test --locked --test job_contract_spec` from Core with both invalid inactive source directions and nullable controls.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":96130,"agent":"gpt-6.3-astra","at":"2026-12-31T08:32:43.139Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f82c7dcb-all/style-parity","wallMs":96130}
