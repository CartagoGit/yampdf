---
id: f-41d4e6de
title: "f-70be4c88 S6 follow-up: Prove generated Summary and public options follow the capability source of truth"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-70be4c88 S6
shipped-in:
  - "7812fcdc9f4e"
---

# f-41d4e6de — f-70be4c88 S6 follow-up: Prove generated Summary and public options follow the capability source of truth

## goal

Meet the criteria mai-code-2-flash found unmet in f-70be4c88 S6:

- `bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` proves the shared exact split-file render sources. Typecheck and the declared project gate pass.: sdk-language/media pair passed 16 runnable tests before the TypeScript file-entry typecheck timed out at 5 seconds; standalone bun x tsc --noEmit and bun run validate passed

## why

The review of f-70be4c88 S6 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-70be4c88: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Prove generated Summary and public options follow the capability source of truth
- **Status**: done
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/client/capability-options.ui.ts`, `apps/preview/src/client/components/image-optimization.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/image-optimization.model.ts`, `apps/preview/src/client/image-optimization.ui.ts`, `new:apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/src/client/styles/components/_templates.scss`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/capabilities.spec.ts`, `new:apps/preview/tests/capability-options.spec.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`, `new:libs/capabilities/sdk-operation-examples.service.spec.ts`, `new:libs/capabilities/sdk-operation-examples.service.ts`, `apps/preview/tests/sdk-language-files.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` proves the shared exact split-file render sources. Typecheck and the declared project gate pass. — proven by apps/preview/tests/capabilities.spec.ts, apps/preview/tests/capability-options.spec.ts, libs/capabilities/sdk-operation-examples.service.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @6b582fa
- ledger: {"activeMs":557540,"agent":"gpt-6-luna","at":"2026-12-15T17:11:43.540Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-41d4e6de-S1/bound-generated-sdk-test-processes","wallMs":557540}
- shipped-in: `7812fcdc9f4e`
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @6b582fa
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @6b582fa
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @6b582fa
- review-log: approved by gpt-5.6-luna — verified at 7812fcdc9f4e, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 1/1: (1) bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail passed 18/18 with 3287 assertions; split-file sources preser… — Independent gpt-5.6-luna review in G50. Exact test source 7812fcdc9f4e reviewed; scoped declaration amend a1d5291c2 was accounted for. Fresh focused tests passed 18/18, typecheck and validate passed. The earlier 5s PHP startup issue is addressed by per-process/per-case bounds in the test-only scope. Approval scoped to f-41d4e6de S1; no release certification claim.

## acceptance

- `bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` proves the shared exact split-file render sources. Typecheck and the declared project gate pass.
