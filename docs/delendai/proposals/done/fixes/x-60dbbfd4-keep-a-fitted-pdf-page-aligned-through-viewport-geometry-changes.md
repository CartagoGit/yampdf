---
id: x-60dbbfd4
title: "Keep a fitted PDF page aligned through viewport geometry changes"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T23:17:12.881Z
shipped-in:
  - "f2a1e052e257463eef08bac1268cb05a6c2f644f"
---

# x-60dbbfd4 — Keep a fitted PDF page aligned through viewport geometry changes

## goal

Preserve the selected local PDF page and its top edge after fitting.

## why

The compiled Studio reader in CI selected page three after fitting page two.

## non-goals

- Changing raster fidelity
- Relaxing existing tolerances

## slices

- global_gate: none

### S1 — Verify page placement against the actual viewport
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/docs/tests/reader.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/reader.spec.ts -t "the compiled CLI studio"` and verify the selected page stays aligned."
- shipped-in: `a62db5573725`
- review-state: done
- review-implementer: gpt-6.2-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f2a1e052e257, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Targeted Chromium reader test held selected PDF page two within one pixel through fitting. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer13-docs.log plus verified local gates on 9b888aeb9

## acceptance

- Run `bun test apps/docs/tests/reader.spec.ts -t "the compiled CLI studio"` and verify the selected page stays aligned.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":230636,"agent":"gpt-6.2-astra","at":"2026-12-30T23:17:23.670Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-60dbbfd4-all/page-fit-alignment","wallMs":230636}
