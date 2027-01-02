---
id: c-5302053c
title: "Verify the complete repeated PDF from a real Preview download click"
kind: chore
status: done
type: proposal
track: quality
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:11:56.520Z
shipped-in:
  - "1d475eb612ea"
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
- **Status**: done
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Extend the existing 4,002-page real Preview case. Require a CDP click on the visible control, a matching browser download completion, and independent file bytes and page count. Use an owned temporary download directory and preserve the direct inline and attachment checks.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'browser publishes exact copies of a two-page source and preserves that PDF when a count is refused'` with its managed runtime. The browser emits completion for the clicked Download control, the file length and SHA-256 match the exact publication, and inspection counts 4,002 pages."
  - "Run `bun run typecheck` and `bun run validate`. The current HTTP open/download and refusal-preserves-publication assertions remain in the case."
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @be9d96c
- ledger: {"activeMs":512837,"agent":"gpt-6.2-sol","at":"2026-12-15T20:23:15.837Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5302053c-S1/verify-the-complete-repeated-pdf-from-a-real","wallMs":512837}
- shipped-in: `1d475eb612ea`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @be9d96c
- review-log: approved by gpt-5.6-luna — verified at 1d475eb612ea, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) retained literal browser receipt reports 1 pass, 0 fail; pages 4002, byteLength 927912, SHA-256 a89af67f55a64867010ff592c39e21085a22278b35d5a412ad568d658a144e2… (2) fresh typecheck and validate PASS; retained validate receipt PASS — Approved as genuine gpt-5.6-luna. Exact canonical source 33eca4c7, shipped test commit 1d475eb612ea. Literal managed-browser evidence verifies real click completion, exact bytes/SHA, 4002 pages, and refusal preservation; no large stress duplicate run. No finish yet pending coordination with the 0.32 delivery.

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'browser publishes exact copies of a two-page source and preserves that PDF when a count is refused'` with its managed runtime. The browser emits completion for the clicked Download control, the file length and SHA-256 match the exact publication, and inspection counts 4,002 pages.
- Run `bun run typecheck` and `bun run validate`. The current HTTP open/download and refusal-preserves-publication assertions remain in the case.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:12:07.543Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5302053c-all/work"}
