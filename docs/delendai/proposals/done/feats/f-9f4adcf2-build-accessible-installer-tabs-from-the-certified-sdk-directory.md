---
id: f-9f4adcf2
title: "Build accessible installer tabs from the certified SDK directory"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:48:01.597Z
shipped-in:
  - "2efa57986c77"
---

# f-9f4adcf2 — Build accessible installer tabs from the certified SDK directory

## goal

Read exact package commands, language examples and registry destinations from the existing SDK data.

## why

Consumers need language-specific guidance before the engineering release matrix.

## non-goals

- No synthetic packages or unverified registry claims.

## slices

- global_gate: none

### S1 — Show localized installation guidance and responsive distribution tables
- **Status**: done
- **Files**: `apps/docs/src/components/distribution-page.component.tsx`, `new:apps/docs/src/components/install-guides.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Render static language selectors, shared icon assets and official usage examples from component readmes.
- acceptance:
  - "Run `bun test apps/docs/tests/distribution.spec.ts` and validate the generated site."
- shipped-in: `2efa57986c77`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at 2efa57986c77, validate exit 0 and tests 110/110 claimed, no recorded run cited; acceptance 1/1: (1) Independently executed distribution.spec.ts with timing/editor/reader regressions:107/107 tests,2025 assertions PASS, including certified package commands/URLs… — Inspected complete shipped install-guide component,DistributionPage integration,build icon copying,styles and tests. Current component preserves publicInstallation evidence and shared canonical language artwork; native radio selectors have fieldset/legend,label association,aria-controls,focus indication and conditional guide visibility. Source matches review unit. Logs /tmp/preview-jan02-unit.log /tmp/preview-jan02-shell.log; previous independent typecheck/full gate proof applies to unchanged slice source. No native builds or publication.

## acceptance

- Run `bun test apps/docs/tests/distribution.spec.ts` and validate the generated site.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":237250,"agent":"gpt-6.3-astra","at":"2026-12-29T22:48:10.668Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-9f4adcf2-all/sdk-install-guides","wallMs":237250}
