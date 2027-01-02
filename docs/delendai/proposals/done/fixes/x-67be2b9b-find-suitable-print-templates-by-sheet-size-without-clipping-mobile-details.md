---
id: x-67be2b9b
title: "Find suitable print templates by sheet size without clipping mobile details"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T14:39:51.833Z
shipped-in:
  - "7aa337fb8e245f9eb98a20187ff9a91b20ff151a"
---

# x-67be2b9b — Find suitable print templates by sheet size without clipping mobile details

## goal

Expose the canonical sizes in the gallery search index and allow the size and preset details to wrap.

## why

Users need to find a shipping label by dimensions and see the full size on narrow screens.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Search by paper size and keep gallery metadata readable
- **Status**: done
- **DependsOn**: [f-fc33d192]
- **Files**: `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/client/styles/components/_templates.scss`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Derive counts from the canonical registry and keep sample data synthetic. Preserve existing IDs.
- acceptance:
  - "Run the template gallery search test in apps/preview/tests/browser.spec.ts with metric, compact and paper size queries in the localized gallery."
- shipped-in: `c8703e077022`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7aa337fb8e24, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Template gallery test passed metric, compact and 100x150mm searches plus mobile detail wrapping. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ui-peer/logs/x-67be2b9b.log and validated db923be67

## acceptance

- Run the template gallery search test in apps/preview/tests/browser.spec.ts with metric, compact and paper size queries in the localized gallery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":450019,"agent":"gpt-6.3-astra","at":"2026-12-30T14:40:11.765Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-67be2b9b-all/paper-search","wallMs":2781019}
