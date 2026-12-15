---
id: x-63ce5114
title: "Wait for explicit SDK selection in a Preview deep link before accepting a final render"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T21:51:00.617Z
shipped-in:
  - "b4ae236bfd31"
---

# x-63ce5114 — Wait for explicit SDK selection in a Preview deep link before accepting a final render

## goal

Keep the final Preview action aligned with the SDK explicitly requested by a documentation deep link when initial catalogue hydration is delayed or fails.

## why

On the 0.27.0 integrated product tree, a real browser with /api/capabilities deliberately delayed and a valid Python execution deep link let a user submit a native render before catalogue resolution. The POST returned 200 and a small two-page PDF existed on the server, but the SDK changed to Python during hydration and the viewer discarded the now-stale receipt before fetching any range. The viewer remained Rendering with zero canvases after eight seconds. The identical document and delayed catalogue without the explicit SDK link rendered both canvases in under three seconds. A failed catalogue also leaves the export-language choices empty. A deliberate native render must still publish the PDF and report that source export is unavailable. Red/green control logs are preview-deeplink-catalog-delay.log and preview-deeplink-catalog-delay-control.log.

## non-goals

- Do not serialize ordinary Preview startup behind the catalogue or change the default runtime.
- Do not trust raw query values as SDK selections, silently fall back for an explicitly selected but unavailable SDK, or change the version plan of an already certified release candidate.

## slices

- global_gate: none

### S1 — Resolve the pending deep-link execution intent before final render
- **Status**: done
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: e2e
- **Decisions**: Recognize the presence of a requested execution only to signal pending selection while reusing the existing compiled-catalogue parser to resolve it. Prevent final actions before validation for that startup route, including direct application invocations. After hydration, preserve the normal selected SDK or its existing unavailability feedback and allow ordinary native startup to remain responsive. For a failed or invalid catalogue selection, require a deliberate engine choice in Summary. Preserve final PDF provenance independently of export source availability. Keep the revision guard and prove a blocked action produces no native POST.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail --test-name-pattern 'SDK deep link'` proves that delayed capability loading never causes the final render to fall back to an unrequested SDK or leave the viewer stuck after activation. Exercise an explicit execution intent, an ordinary-link control, and recovery after a failed catalogue through a deliberate native choice."
  - "`bun test apps/preview/tests/preview-command-timing.spec.ts --bail` preserves generation and viewer timing."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `b4ae236bfd31`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b4ae236bfd31, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the g87 review worktree at the tree containing delivery b4ae236bfd31 (ancestor of HEAD) with the pinned managed engine provisioned (… (2) Ran exactly as declared: exit 0, 3 pass, 0 fail (15 expect calls) — generation and viewer timing preserved. (3) Both ran exactly as declared in the same worktree: exit 0 — bun run typecheck and bun run validate ('validate: PASS'). — Delivery b4ae236bfd31 verified: while a deep link's execution target is still validating against the delayed capability catalog, the SDK execution select is disabled (and the engine choice pinned stable via the selectedIndex/disabled guard), then re-enabled with the correct block state (sdkExecutionLinkUnresolved or none) — the final render can no longer fall back to an unrequested SDK nor strand the viewer. Covers studio-controller.service.ts, preview-command.service.ts, summary-feature.service.ts, i18n copy, and both spec files per the slice's file list. All gates first-attempt green. No defects.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/create/gpt-6-luna/x-63ce5114-all-G2/preview-deeplink-catalog-delay on develop (refs/heads/wip/create/gpt-6-luna/x-63ce5114-all-G2/preview-deeplink-catalog-delay) (b4ae236bfd31d5af5d4994bbff44473f3c57e2b1), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail --test-name-pattern 'SDK deep link'` proves that delayed capability loading never causes the final render to fall back to an unrequested SDK or leave the viewer stuck after activation. Exercise an explicit execution intent, an ordinary-link control, and recovery after a failed catalogue through a deliberate native choice.
- `bun test apps/preview/tests/preview-command-timing.spec.ts --bail` preserves generation and viewer timing.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":590000,"agent":"gpt-6-luna","at":"2026-12-14T21:51:06.430Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-63ce5114-all-G2/preview-deeplink-catalog-delay","wallMs":2443000}
