---
id: x-fedec7d4
title: "Verify the twelve-label stock sheet against the rendered A4 page"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T15:20:44.973Z
shipped-in:
  - "8298971b7b72"
---

# x-fedec7d4 — Verify the twelve-label stock sheet against the rendered A4 page

## goal

Check the real page count and paper size as well as fixed label dimensions.

## why

Preview CI still assumes an obsolete fractional grid spanning two pages, so it rejects the actual three by four die-cut stock.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Validate the physical sheet and guard its page count
- **Status**: done
- **DependsOn**: [f-fc33d192]
- **Files**: `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: type
- **Decisions**: Derive counts from the canonical registry and keep sample data synthetic. Preserve existing IDs.
- acceptance:
  - "Run `bun test apps/preview/tests/reader.spec.ts` and check label geometry through the real PDF engine."
- shipped-in: `8298971b7b72`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at 8298971b7b72, validate exit 0 and tests 107/107 claimed, no recorded run cited; acceptance 1/1: (1) Independently executed reader.spec.ts with timing/editor/distribution:107/107 tests,2025 assertions PASS including twelve labels,3x62mm columns,4x64mm rows,A4 … — Inspected shipped reader and real-core page-count/box regression patch. Reproduced label-only real-engine assertion without all-template builds; explicit existing native+worker binaries,offline managed engine. Tested source matches review unit. Logs /tmp/preview-jan02-unit.log /tmp/preview-jan02-label-render.log. Existing typecheck and full validate proof applies to unchanged slice source.

## acceptance

- Run `bun test apps/preview/tests/reader.spec.ts` and check label geometry through the real PDF engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":132000,"agent":"gpt-6.3-astra","at":"2026-12-30T15:20:50.427Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-fedec7d4-all/sheet-geometry","wallMs":132000}
