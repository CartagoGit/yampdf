---
id: x-f1f95f3b
title: "Wait for verified SDK readiness after restoring a Preview receipt"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T05:19:00.004Z
---

# x-f1f95f3b — Wait for verified SDK readiness after restoring a Preview receipt

## goal

Make the installed-SDK browser acceptance deterministically exercise an explicit render after reload and SDK readiness.

## why

Protected pre-alpha v0.34.0 workflow 49721751386 attempt 1 failed the 390px replacement check before npm publication. A controlled exact-source replay held post-reload health: the previous Python PDF was correctly restored, the selected JavaScript option and Render were disabled pending verification, and the synthetic click produced zero final requests. After readiness, a new explicit click renders the JavaScript replacement.

## non-goals

- Change production selection, release guards or PDF lifecycle behavior.
- Alter an existing tag, relax timeouts, skip tests, or publish a package.

## slices

- global_gate: none

### S1 — Synchronize the checked browser interaction with the SDK readiness it requires
- **Status**: review
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Hold the post-reload health request in the narrow installed-SDK proof and verify the previous receipt remains intact and no final render starts while the control is blocked. Release the real response, await the correct selected SDK and the actual enabled Render control, invoke the explicit user action, then verify the JavaScript execution and changed PDF publication. Reuse existing CDP and timeout helpers, with finally cleanup.
- acceptance:
  - "Run `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK preserves the previous receipt' --bail` with a pinned real worker, Chromium and installed Python/JavaScript SDKs. Both 1440px and 390px must pass, the deliberate delayed health case must preserve the Python receipt and require an explicit JavaScript render."
  - "Run `bun run typecheck` and `bun run validate`. Verify the diff is test-only and the production and publication gates are unchanged."
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @6848a01
- ledger: {"activeMs":512703,"agent":"gpt-6-luna","at":"2026-12-16T05:30:30.703Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-f1f95f3b-S1/wait-for-verified-sdk-readiness-after-restoring","wallMs":512703}
- shipped-in: `26f514446875`

## acceptance

- Run `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK preserves the previous receipt' --bail` with a pinned real worker, Chromium and installed Python/JavaScript SDKs. Both 1440px and 390px must pass, the deliberate delayed health case must preserve the Python receipt and require an explicit JavaScript render.
- Run `bun run typecheck` and `bun run validate`. Verify the diff is test-only and the production and publication gates are unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T05:19:05.935Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-f1f95f3b-all/work"}
