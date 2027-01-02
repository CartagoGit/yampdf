---
id: x-f062e347
title: "Avoid polling Preview sessions while the browser is still rendering"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T04:04:34.671Z
---

# x-f062e347 — Avoid polling Preview sessions while the browser is still rendering

## goal

Wait for the requested PDF to be committed and drawn before asking the Preview server for its publication identity.

## why

The integrated matrix calls the session endpoint every 25 ms even while the previous template is still on screen. Avoid serializing the session repeatedly across 57 renders.

## non-goals

- Do not skip templates, narrow the tested viewports, relax byte checks or change production behavior.

## slices

- global_gate: none

### S1 — Gate session reads on visible publication identity and measure the matrix
- **Status**: review
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Keep polling the local browser state and retain independent server evidence and exact publication checks. Measure session reads for every built-in.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts -t "integrated built-in viewport matrix"` with the pinned browser."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `03fa2fc34f83`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts -t "integrated built-in viewport matrix"` with the pinned browser.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":212793,"agent":"gpt-6.3-astra","at":"2026-12-30T04:04:40.389Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f062e347-all/preview-session-reads","wallMs":1005793}
