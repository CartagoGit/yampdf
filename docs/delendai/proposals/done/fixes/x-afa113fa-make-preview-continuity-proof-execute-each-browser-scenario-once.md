---
id: x-afa113fa
title: "Make Preview continuity proof execute each browser scenario once"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T18:08:49.822Z
shipped-in:
  - "5ca68fad8b74"
---

# x-afa113fa — Make Preview continuity proof execute each browser scenario once

## goal

Make the existing desktop and mobile Preview continuity checks fail at the actual phase, avoid repeating mutable setup, and retain every visual, PDF, keyboard, reload and publication assertion.

## why

The documentation deep link passes in Chromium, but its full acceptance run in f-9cedc316 failed at tabs-html in the existing desktop continuity test. A clean detached baseline at 0832769b reproduced the existing test failure against the same source with 180s outer timeout. The same test has also passed alone on the candidate. The existing INITIAL_SCENARIO is a long, stateful expression run through evaluateEventually, which can retry the entire expression after evaluation errors. Preserve the existing checks and remove test-harness retries that repeat actions.

## non-goals

- Changing Preview product behavior to satisfy the harness
- Blanket timeout increases
- Skipping desktop or mobile behaviors
- Changing local browser or worker ownership and cleanup

## slices

- global_gate: none

### S1 — Run the continuity scenario once and report bounded phase state
- **Status**: done
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`
- **Gate**: e2e
- **Decisions**: Reuse owned CDP navigation and existing browser helpers. Execute mutable setup once per intended page context, observe milestones and collect a result with bounded phase timeouts and the last useful diagnostic. Keep sequential browser ownership and existing assertions. Capture prior/current test evidence on the same host.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts -t 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves both desktop and mobile scenario paths without errors."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @97dfbde
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @97dfbde
- ledger: {"activeMs":1552506,"agent":"gpt-5.6-luna","at":"2026-12-12T19:30:52.506Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-afa113fa-S1/make-preview-continuity-proof-execute-each","wallMs":3221506}
- shipped-in: `5ca68fad8b74`
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @97dfbde
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @97dfbde
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2
- follow-up: x-455ba82e
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @97dfbde
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @97dfbde
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @97dfbde
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @97dfbde
- review-log: requested_changes by mai-code-2 — The targeted desktop/mobile continuity scenario passes 2/2, but the broader browser acceptance is not met. A full browser rerun failed in the continuity test with Owned CDP target detached/not-started, and a second full rerun plus the isolated hot-reload test failed with Owned CDP target detached during navigation/evaluation. Full suite evidence is therefore incomplete and nonpassing; rerun with a stable owned CDP navigation/target lifecycle and prove the broader browser spec exits 0.; unmet: `bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass. => The full suite rerun failed in continuity with target detached/not-started, and a second rerun failed in the current-finals/hot-reload test with owned CDP target detached. The isolated hot-reload rerun also detached during navigation. This is a reproducible browser-target lifecycle blocker in the broader acceptance, despite the exact continuity targeted scenario passing 2/2.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts -t 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves both desktop and mobile scenario paths without errors.
- `bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T18:08:54.913Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-afa113fa-all/work"}
