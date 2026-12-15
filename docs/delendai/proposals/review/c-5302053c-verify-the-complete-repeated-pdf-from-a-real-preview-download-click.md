---
id: c-5302053c
title: "Verify the complete repeated PDF from a real Preview download click"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:11:56.520Z
---

# c-5302053c — Verify the complete repeated PDF from a real Preview download click

## goal

Catch a Preview download handler that serves a truncated PDF to the browser despite the final document and HTTP endpoint preserving every page.

## why

The existing 4,002-page scenario verifies bytes from the real download and open URLs, and the 400,000-page case also verifies exact HTTP bytes. An isolated Chromium run exercised the clickable Download control and confirmed the managed output file matches the publication checksum and contains all 4,002 pages.

## non-goals

- Repeat a 400,000-page workload merely to exercise the browser download manager.
- Change PDF generation limits, export routes or product code for an evidence-only change.

## slices

- global_gate: none

### S1 — Exercise the managed browser download against the published repeated PDF
- **Status**: review
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Extend the existing 4,002-page real Preview case. Require a CDP click on the visible control, a matching browser download completion, and independent file bytes and page count. Use an owned temporary download directory and preserve the direct inline and attachment checks.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'browser publishes exact copies of a two-page source and preserves that PDF when a count is refused'` with its managed runtime. The browser emits completion for the clicked Download control, the file length and SHA-256 match the exact publication, and inspection counts 4,002 pages."
  - "Run `bun run typecheck` and `bun run validate`. The current HTTP open/download and refusal-preserves-publication assertions remain in the case."
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @be9d96c
- ledger: {"activeMs":512837,"agent":"gpt-6.2-sol","at":"2026-12-15T20:23:15.837Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5302053c-S1/verify-the-complete-repeated-pdf-from-a-real","wallMs":512837}
- shipped-in: `1d475eb612ea`

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'browser publishes exact copies of a two-page source and preserves that PDF when a count is refused'` with its managed runtime. The browser emits completion for the clicked Download control, the file length and SHA-256 match the exact publication, and inspection counts 4,002 pages.
- Run `bun run typecheck` and `bun run validate`. The current HTTP open/download and refusal-preserves-publication assertions remain in the case.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:12:07.543Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5302053c-all/work"}
