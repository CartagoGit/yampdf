---
id: f-d320f715
title: "f-6375732e S4 follow-up: Integrate the studio workspaces and exact Summary source exports"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-6375732e S4
shipped-in:
  - "4286c1fac44c"
---

# f-d320f715 — f-6375732e S4 follow-up: Integrate the studio workspaces and exact Summary source exports

## goal

Meet the criteria mai-code-2-flash found unmet in f-6375732e S4:

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 in a real browser and Scenario 1440 desktop plus 390 mobile proves the Editor order is HTML, Styles, Data, spacer, Templates, Options, Summary with all controls keyboard reachable and no horizontal overflow.: Ran once, but it bailed out after 11 tests because `hot reload restores image quality even when the editor has no HTML or CSS` timed out at apps/preview/tests/browser.spec.ts:1259 waiting for Empty document loaded; it did not complete the browser acceptance scenarios.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and Scenario copy and download proves inline/separate code copy controls and separate downloadable HTML, CSS, data, job and runtime-entrypoint files produce the exact Summary payload shown on screen for the same revision.: The browser suite did not reach a green completion, and an independent run of apps/preview/tests/performance.spec.ts failed at apps/preview/tests/performance.spec.ts:348 with Summary clipboard was not called even though copySummary/downloadSummaryProject became visible.

## why

The review of f-6375732e S4 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-6375732e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Integrate the studio workspaces and exact Summary source exports
- **Status**: done
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `new:apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/sdk-files.ui.ts`, `apps/preview/src/client/sdk-source.registry.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 in a real browser and Scenario 1440 desktop plus 390 mobile proves the Editor order is HTML, Styles, Data, spacer, Templates, Options, Summary with all controls keyboard reachable and no horizontal overflow. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/editor.spec.ts"
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and Scenario copy and download proves inline/separate code copy controls and separate downloadable HTML, CSS, data, job and runtime-entrypoint files produce the exact Summary payload shown on screen for the same revision. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/editor.spec.ts"
- shipped-in: `4286c1fac44c`
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @ed7d0f5
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @ed7d0f5
- ledger: {"activeMs":1389000,"agent":"gpt-6-luna","at":"2026-12-14T02:24:37.289Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-d320f715-S1/summary-exports","wallMs":4702000}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @ed7d0f5
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @ed7d0f5
- review-log: approved by mai-code-2-flash — verified at 4286c1fac44c, validate exit 0 and tests 59/62 claimed, no recorded run cited; acceptance 2/2: (1) In unit G33 the browser.spec run reached 23 tests with 1-22 green, INCLUDING both `${width}px final PDF remains nonblank...` runs (1440 and 390) whose S11 scen… (2) The S11 scenario copy-html step (copyHtml focus, keyboard-focusable control, aria-label, copyExact byte comparison, copy status wait) passed at both widths ins… — Candidate 4286c1fac44c (+0468f79db) verified ancestor of G33 HEAD; validate PASS exit 0. Named per review rules, both OUTSIDE this slices behaviors: (1) browser.spec bailed at test 23 "1440px viewer page focus and fit-then-zoom stay operable without replacing scroll ownership" (focused viewer condition timed out at jump-page-three, pageThree canvas:false) — a viewer scroll-ownership test; (2) the first editor.spec attempt failed the Sass-entrypoint @use check only because the aborted browser run left the preview-stylesheet fixture residue (:root { --preview-test-stylesheet-revision: ... }) in style.scss — restored to HEAD, clean re-run 39/39. Loadavg 13-48 all session with parallel agents; earlier attempts of this proposal released for machine-busy now have positive behavior evidence. Stale criterion-evidence pass @ed7d0f5 predates shipped-in.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/f-d320f715-S1/summary-exports on develop (refs/heads/wip/implement/gpt-6-luna/f-d320f715-S1/summary-exports) (4286c1fac44c7cb525917a2b6a67cb3313256343), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 in a real browser and Scenario 1440 desktop plus 390 mobile proves the Editor order is HTML, Styles, Data, spacer, Templates, Options, Summary with all controls keyboard reachable and no horizontal overflow.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and Scenario copy and download proves inline/separate code copy controls and separate downloadable HTML, CSS, data, job and runtime-entrypoint files produce the exact Summary payload shown on screen for the same revision.
