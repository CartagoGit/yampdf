---
id: f-e10042aa
title: "f-3918e099 S3 follow-up: Show actual execution and keep the static documentation handoff honest"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-3918e099 S3
shipped-in:
  - "93a56683e5c3"
---

# f-e10042aa — f-3918e099 S3 follow-up: Show actual execution and keep the static documentation handoff honest

## goal

Meet the criteria mai-code-2-flash found unmet in f-3918e099 S3:

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK|documentation links' --timeout 120000 --bail` proves desktop and mobile EN/ES label the actual final execution, supported and unavailable selections remain distinguishable, dark/reduced-motion controls remain usable, stale previous provenance cannot be silently replaced and explicit Render is required after handoff.: documentation-link tests 2/2 passed; selected-SDK tests 2 skipped because preview-publication.json is missing, so viewport/provenance acceptance did not execute

## why

The review of f-3918e099 S3 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-3918e099: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Show actual execution and keep the static documentation handoff honest
- **Status**: done
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_summary.scss`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/server/sdk-execution-config.service.ts`, `apps/preview/src/server/sdk-execution.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/sdk-execution.spec.ts`, `libs/capabilities/preview-link.model.ts`, `new:libs/capabilities/sdk-execution.model.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/playground.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK|documentation links' --timeout 120000 --bail` proves desktop and mobile EN/ES label the actual final execution, supported and unavailable selections remain distinguishable, dark/reduced-motion controls remain usable, stale previous provenance cannot be silently replaced and explicit Render is required after handoff. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/sdk-execution.spec.ts, libs/capabilities/sdk-operation-examples.service.spec.ts, apps/docs/tests/playground.spec.ts"
- shipped-in: `93a56683e5c3`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 93a56683e5c3, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g58, engine provisioned, delivery 93a56683e5c3 the pack's single commit, ancestor of… — Single acceptance command executed verbatim (with the SDK test manifest env the selected-SDK tests require — the same manifest the preview-sdk-proof flow produces); gate e2e = this targeted pinned-browser run, green4/4. Non-goals hold: docs/playground handoff stays static (no hidden execution), provenance display is read-only until explicit Render.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK|documentation links' --timeout 120000 --bail` proves desktop and mobile EN/ES label the actual final execution, supported and unavailable selections remain distinguishable, dark/reduced-motion controls remain usable, stale previous provenance cannot be silently replaced and explicit Render is required after handoff.
