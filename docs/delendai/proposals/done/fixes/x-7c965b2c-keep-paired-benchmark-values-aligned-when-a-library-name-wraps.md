---
id: x-7c965b2c
title: "Keep paired benchmark values aligned when a library name wraps"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T04:27:55.429Z
shipped-in:
  - "2e167fff0a51"
---

# x-7c965b2c — Keep paired benchmark values aligned when a library name wraps

## goal

Align each sample label and its metrics across desktop widths and preserve the compact mobile comparison.

## why

Independent stacks can drift by a full line when individual library names or measurements wrap.

## non-goals

- Do not change evidence, ranking or units.

## slices

- global_gate: none

### S1 — Share row tracks across paired measurements
- **Status**: done
- **DependsOn**: [x-01ce3a8b]
- **Files**: `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/benchmarks.spec.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`
- **Gate**: type
- **Decisions**: Test the rendered table with long labels and values in the pinned browser.
- acceptance:
  - "Run bun test apps/docs/tests/benchmarks.spec.ts with the pinned engine and verify wrapped data stays aligned without overflow."
- shipped-in: `2e167fff0a51`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at 2e167fff0a51, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) Independently executed pinned-engine Docs browser suite against verified paired-final artifact. Desktop long-label and large-value mutation asserts every per-l… — Inspected delivered subgrid shared-track implementation and explicit table accessibility roles. Source matches review unit; typecheck and validate exit 0. Logs /tmp/bench-jan01-tests.log /tmp/bench-jan01-typecheck.log /tmp/bench-jan01-validate.log.

## acceptance

- Run bun test apps/docs/tests/benchmarks.spec.ts with the pinned engine and verify wrapped data stays aligned without overflow.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":300304,"agent":"gpt-6.3-astra","at":"2026-12-30T04:28:02.611Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-7c965b2c-all-G2/paired-sample-alignment","wallMs":300304}
