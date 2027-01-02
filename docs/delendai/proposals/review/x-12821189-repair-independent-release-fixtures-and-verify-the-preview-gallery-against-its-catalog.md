---
id: x-12821189
title: "Repair independent release fixtures and verify the Preview gallery against its catalog"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T23:06:10.645Z
---

# x-12821189 — Repair independent release fixtures and verify the Preview gallery against its catalog

## goal

Restore the affected pre-alpha certification gates while retaining hermetic CLI fixtures and real cross-viewport gallery verification.

## why

The hosted run for 16ca5885b missed the extracted repository cache implementation in isolated release fixtures. The Preview capability suite expects the old fixed gallery size after adding the resume template. The same fixture failure reproduces on the exact prepared 0.46.0 commit.

## non-goals

- No release version, package source, registry operation, Preview behavior, or scope change to the certified release. Require fresh certification of the exact corrected candidate.

## slices

- global_gate: none

### S1 — Repair the fixtures and replay the certification tests
- **Status**: review
- **Files**: `tools/scripts/release/engine/tests/fixture.helper.ts`, `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: Copy the actual shared cache library into the same isolated fixtures as its compatibility wrapper. Keep the fixture subprocess rooted in its disposable repository.
Measure the exact visible built-in template IDs before and after the operation switch and compare both to the canonical gallery registry. Continue verifying actual workspace and SDK example behavior and cross-theme geometry.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/` from the exact candidate and verify the previously failing CLI subprocess cases pass."
  - "Run `bun test apps/preview/tests/capabilities.spec.ts --timeout 60000` with the admitted headless browser and worker. Verify the three viewports preserve the actual gallery and operation state. Run `bun run validate`."
- shipped-in: `d436eb42d496`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/release/engine/tests/` from the exact candidate and verify the previously failing CLI subprocess cases pass.
- Run `bun test apps/preview/tests/capabilities.spec.ts --timeout 60000` with the admitted headless browser and worker. Verify the three viewports preserve the actual gallery and operation state. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":269680,"agent":"gpt-6.2-sol","at":"2026-12-27T23:06:18.438Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-12821189-all/exact-release-test-fixtures","wallMs":269680}
