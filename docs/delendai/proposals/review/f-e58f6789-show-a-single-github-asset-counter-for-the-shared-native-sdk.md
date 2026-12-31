---
id: f-e58f6789
title: "Show a single GitHub asset counter for the shared native SDK"
kind: feat
status: review
type: proposal
track: downloads
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:47:33.228Z
---

# f-e58f6789 — Show a single GitHub asset counter for the shared native SDK

## goal

Show the exact current C and C++ archive download count with its observation time, separate from registry package counts.

## why

Both bindings consume a single release asset. Adding its counter twice or counting checksums would misstate native usage.

## non-goals

- Do not infer language usage or daily downloads from a shared cumulative asset counter.

## slices

- global_gate: none

### S1 — Read only the verified native archive on public Pages
- **Status**: review
- **Files**: `new:libs/package-downloads/native-counter.service.ts`, `new:libs/package-downloads/tests/native-counter.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/client/downloads.ui.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/downloads.spec.ts`, `apps/downloads/src/styles/downloads.scss`, `apps/downloads/src/components/downloads-chart.component.tsx`, `apps/downloads/src/components/downloads-share.component.tsx`
- **Gate**: type
- **Decisions**: Use one bounded public request per tag, verifying the archive download URL, digest, tag and asset identity. Preserve offline behavior and omit unavailable counts.
- acceptance:
  - "Run `bun test libs/package-downloads/tests` and prove exact asset matching, deduplication and failure isolation."
  - "Run `bun run validate` after a Chromium check against the public API."
- shipped-in: `10ff2edc4533`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test libs/package-downloads/tests` and prove exact asset matching, deduplication and failure isolation.
- Run `bun run validate` after a Chromium check against the public API.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":654177,"agent":"gpt-6.3-astra","at":"2026-12-30T23:47:39.991Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-e58f6789-all/native-counter","wallMs":1669177}
