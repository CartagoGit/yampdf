---
id: x-2650a90a
title: "Block incompatible Preview execution without switching the selected SDK"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T02:32:16.248Z
shipped-in:
  - "76da85116b12"
---

# x-2650a90a — Block incompatible Preview execution without switching the selected SDK

## goal

Keep the chosen execution engine visible and prevent final render requests while that engine cannot run the current document operation or output mode, or its installation is unavailable.

## why

On develop d5019e71, Studio disables a selected .NET option when switching from render to counted repeat, but keeps its ID. PreviewCommand only blocks an initially checking or unresolved SDK link and still sends the selected SDK on incompatible final requests. The server already refuses these requests. Related completed proposals f-07862b14 and r-b953c72d define the installed SDK operations.

## non-goals

- Add operations to any SDK, substitute native execution automatically, or change server validation or SDK package-proof policy.
- Change draft generation, the projection language, export examples, or the capability gallery selection.

## slices

- global_gate: none

### S1 — Use the same execution eligibility for the option, status and final action
- **Status**: done
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse Studio's derived document operation and existing capability lookup, native-file decision, configuration state and localized reason keys. Compute a single reason per execution choice for the option, Summary status and selected final action. Resynchronize on document state, locale, catalog/deep-link resolution and health installation changes without clearing the selected ID. Remove the startup/change path's independent unconditional unblock. Ensure the final command checks the synchronized decision before canceling work and rechecks after asynchronous preparation before issuing a final render or materialization request; the click handler also handles the browser's native keyboard activation. Keep the existing final publication and its download usable and keep Native available as an explicit choice.
- acceptance:
  - "Run `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'Preview keeps an incompatible SDK selection|SDK deep link' --bail` with the managed browser. Use the genuine catalog and controlled local SDK health response. Publish a small native baseline PDF and record its hash, publication ID and usable download. Select .NET for ordinary single render (repeat off). Counted repeat, data-backed batch and sequential native-file repeat retain .NET and the baseline PDF, show the matching English and Spanish reasons, disable the final action and send no final request, including from pointer activation, native Enter on the final action, and a dispatched click that exercises the command guard. Monitor both final endpoints, /api/render and final /api/projection (payload final === true)."
  - "In `apps/preview/tests/browser.spec.ts` restore ordinary render to re-enable and submit the selected .NET request even after a blocked attempt, and explicitly select Native in repeat to verify its supported action and native payload. Cover asynchronous loss and recovery of the selected installation through local health and preserve unresolved deep-link behavior; a compatible but unconfigured SDK must stay selected and send no final request. Give the delayed Python deep-link test a configured health response to exercise its compatible request. Keep the separate installed .NET runtime proof intact."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @1a2e183
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1a2e183
- ledger: {"activeMs":384203,"agent":"gpt-6-luna","at":"2026-12-16T02:43:23.203Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-2650a90a-S1/block-incompatible-preview-execution-without","wallMs":384203}
- shipped-in: `76da85116b12`
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @1a2e183
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1a2e183
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @1a2e183
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1a2e183
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @1a2e183
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1a2e183
- review-log: approved by gpt-5.6-luna — verified at 76da85116b12, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 3/3: (1) independent managed-browser replay passed 4/4 with 68 expectations: incompatible selected SDK preserves prior native PDF/hash/download, blocks final render/pro… (2) same exact replay covered Python delayed/failing catalog, recovery and unresolved deep-link behavior; retained owner hydrated evidence is 40 pass/2 optional in… (3) bun run typecheck and bun run validate passed — Genuine Luna review on canonical bd489fc8d7a4b59ac5171aa12a0935806ca92e9e; independent exact browser replay green after engine hydration, prior failure stamps reconciled by current evidence.

## acceptance

- Run `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'Preview keeps an incompatible SDK selection|SDK deep link' --bail` with the managed browser. Use the genuine catalog and controlled local SDK health response. Publish a small native baseline PDF and record its hash, publication ID and usable download. Select .NET for ordinary single render (repeat off). Counted repeat, data-backed batch and sequential native-file repeat retain .NET and the baseline PDF, show the matching English and Spanish reasons, disable the final action and send no final request, including from pointer activation, native Enter on the final action, and a dispatched click that exercises the command guard. Monitor both final endpoints, /api/render and final /api/projection (payload final === true).
- In `apps/preview/tests/browser.spec.ts` restore ordinary render to re-enable and submit the selected .NET request even after a blocked attempt, and explicitly select Native in repeat to verify its supported action and native payload. Cover asynchronous loss and recovery of the selected installation through local health and preserve unresolved deep-link behavior; a compatible but unconfigured SDK must stay selected and send no final request. Give the delayed Python deep-link test a configured health response to exercise its compatible request. Keep the separate installed .NET runtime proof intact.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-16T02:32:21.850Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-2650a90a-all-G2/work"}
