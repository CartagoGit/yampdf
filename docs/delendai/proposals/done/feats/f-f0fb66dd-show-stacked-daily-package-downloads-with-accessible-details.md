---
id: f-f0fb66dd
title: "Show stacked daily package downloads with accessible details"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:56:27.250Z
shipped-in:
  - "f7831a86c6921c4d407a0a8361acae8f2d51478e"
---

# f-f0fb66dd — Show stacked daily package downloads with accessible details

## goal

Make daily published counts comparable across packages and keep report sections navigable on small screens.

## why

The daily graph only exposes npm totals and report sections compete for space.

## non-goals

- No collector or provider changes.
- No synthetic production measurements.

## slices

- global_gate: none

### S1 — Build the localized stacked chart and collapsible report
- **Status**: done
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/styles/downloads.scss`, `new:apps/downloads/src/components/downloads-chart.component.tsx`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` with stacked daily series, report disclosures and tooltip interactions."
- shipped-in: `f7831a86c692`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at f7831a86c692, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 1/1: (1) 10 downloads tests passed with 368 assertions. Reviewed live localized package route test for chart stacks, disclosures and tooltip day and row content with Ch… — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on c5fdc39b4 for viewer and 57664d890 for Downloads. Retained local test results. No public mutation.

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` with stacked daily series, report disclosures and tooltip interactions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-30T16:56:31.002Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-f0fb66dd-all/work"}
