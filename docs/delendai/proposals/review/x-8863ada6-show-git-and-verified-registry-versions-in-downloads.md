---
id: x-8863ada6
title: "Show Git and verified registry versions in Downloads"
kind: fix
status: review
type: proposal
track: downloads
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T15:24:09.393Z
---

# x-8863ada6 — Show Git and verified registry versions in Downloads

## goal

Help consumers distinguish the latest component Git release from the version they can install in the public registry.

## why

A paired v0.52.0 Docs build carried TypeScript Git release 0.18.4 and verified npm release 0.18.3. The catalog retained both values while the localized package cards and detail pages omitted the Git version.

## non-goals

- Changing publication policy, introducing new version state, or deploying Docs.

## slices

- global_gate: none

### S1 — Render the two existing version identities in cards and details
- **Status**: review
- **Files**: `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the canonical PackageIdentity and one localized version component. Preserve the verified registry evidence and omit redundant Git version text when the versions agree.
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` with a bilingual mismatched, matching, and unpublished package version fixture."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `11329d2fbbfe`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/docs/tests/downloads.spec.ts @1df88a2

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` with a bilingual mismatched, matching, and unpublished package version fixture.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":173000,"agent":"gpt-6.2-sol","at":"2026-12-28T15:24:16.420Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-8863ada6-all/downloads-git-and-registry-versions","wallMs":173000}
