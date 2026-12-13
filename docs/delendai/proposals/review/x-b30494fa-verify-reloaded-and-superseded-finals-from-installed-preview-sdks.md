---
id: x-b30494fa
title: "Verify reloaded and superseded finals from installed Preview SDKs"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:18:30.462Z
---

# x-b30494fa — Verify reloaded and superseded finals from installed Preview SDKs

## goal

Complete the outstanding final-publication acceptance evidence from f-3918e099 S2 with real installed SDK tests for exact restoration and concurrent cancellation.

## why

Independent review confirmed existing offline assertions for provenance, tampering, downloads and stale tokens. It identified two untested transitions: restoring a selected installed SDK final across reload, and witnessing one live installed SDK operation be cancelled by a newer installed SDK operation. A two-file draft passed five focused tests and 143 assertions with exact 0.19 product-equivalent packages. No product behavior change was required.

## non-goals

- Replace installed SDKs with mocked output or assert an Exact label when a deep link restores different editor source.
- Change selected SDK behavior, widen supported languages, add a new toolbox, download packages or publish artifacts.

## slices

- global_gate: none

### S1 — Exercise real selected SDK final reload and supersession paths
- **Status**: review
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the existing opt-in verified local package fixture and fixed offline drivers. Exercise normal SSE source-preserving reload and full deep-link reload separately. Preserve prior final provenance and compare exact open/download bytes in both cases, with Exact or Previous determined by actual editor identity. In the overlap case wait for the real older SDK's owned container and worker with a bounded independent observation, then commit a newer selected installed SDK final and verify older cancellation, resource cleanup and exact final digest. Keep existing unqualified runner defaults.
- acceptance:
  - "With the verified local package manifest supplied through `YAMPDF_PREVIEW_SDK_TEST_MANIFEST`, the focused `apps/preview/tests/browser.spec.ts` selected SDK cases prove exact provenance, publication identity, correct labels, and unchanged open/download SHA across desktop and mobile reload."
  - "The real selected SDK overlap case in `apps/preview/tests/preview.spec.ts` claims the older SDK worker before starting a newer SDK final, reports STALE_RENDER for the old operation, removes its owned files/container and exports only the newer final digest."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @7810746
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @7810746
- ledger: {"activeMs":394046,"agent":"gpt-6.2-sol","at":"2026-12-13T11:27:48.046Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b30494fa-S1/verify-reloaded-and-superseded-finals-from","wallMs":394046}
- shipped-in: `08ae49c4b9cf`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @7810746
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @7810746

## acceptance

- With the verified local package manifest supplied through `YAMPDF_PREVIEW_SDK_TEST_MANIFEST`, the focused `apps/preview/tests/browser.spec.ts` selected SDK cases prove exact provenance, publication identity, correct labels, and unchanged open/download SHA across desktop and mobile reload.
- The real selected SDK overlap case in `apps/preview/tests/preview.spec.ts` claims the older SDK worker before starting a newer SDK final, reports STALE_RENDER for the old operation, removes its owned files/container and exports only the newer final digest.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:18:37.042Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b30494fa-all/work"}
