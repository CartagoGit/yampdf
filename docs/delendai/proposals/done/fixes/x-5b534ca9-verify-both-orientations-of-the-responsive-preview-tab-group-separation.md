---
id: x-5b534ca9
title: "Verify both orientations of the responsive Preview tab group separation"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:53:09.443Z
shipped-in:
  - "149cd042966e"
---

# x-5b534ca9 — Verify both orientations of the responsive Preview tab group separation

## goal

Keep the full browser acceptance strict when the secondary tabs intentionally wrap below the primary tabs on narrow screens.

## why

Hosted Preview on 7de5674d successfully produced and inspected the exact final PDF at 390px. Its only failing value in the long replay was a desktop-horizontal gap assertion, while x-ef9cf3fb makes both tab groups visible in two rows on mobile. The focused real responsive geometry suite passed the expected mobile layout.

## non-goals

- Keep the physical tab layout, publication, render, export, PDF measurements and unrelated replay assertions unchanged.

## slices

- global_gate: none

### S1 — Measure the gap horizontally in one row and vertically in wrapped rows
- **Status**: done
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Read live control rectangles and require real separation along the current layout axis. Preserve desktop gap rigor and every existing PDF nonblank, responsive, orientation, publication and export assertion. Match the native Chrome behavior in the complete Preview suite.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @35981bd
- ledger: {"activeMs":69965,"agent":"gpt-6.2-sol","at":"2026-12-11T20:10:34.965Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5b534ca9-S1/verify-wrapped-preview-tab-separation","wallMs":69965}
- shipped-in: `149cd042966e`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- follow-up: x-0add945b
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @35981bd
- review-log: requested_changes by mai-code-2-independent-reviewer — The delivered test change does not satisfy the browser acceptance: both exact 1440px and 390px final-PDF scenarios timeout reproducibly at the `tabs-html` step. The full browser suite reached 12/13 before the 1440px S11 scenario failed. `bun run typecheck` and `bun run validate` pass. To approve, rerun the exact browser scenarios at 1440x900 and 390x844 and prove the final PDF remains nonblank across tabs, templates, reload and hot reload with no `tabs-html` timeout.; unmet: `bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths. => At 1440x900 and 390x844, the exact final-PDF browser scenario timed out at `tabs-html` after selecting the HTML tab. The full suite reached 12 passing tests, then failed the 1440px S11 scenario; both exact width reruns reproduced the timeout. This is a failing browser criterion, while `bun run typecheck` and `bun run validate` passed independently.
- review-attribution: gpt-6.2-sol from commit 9d7bf974311f names refs/heads/wip/implement/gpt-6.2-sol/x-5b534ca9-S1/verify-wrapped-preview-tab-separation (9d7bf974311f57d7f6ac5a43324bfc5e5eff10bf), opened by mai-code-2-independent-reviewer

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths.
- `bun run typecheck` and `bun run validate` exit 0.
