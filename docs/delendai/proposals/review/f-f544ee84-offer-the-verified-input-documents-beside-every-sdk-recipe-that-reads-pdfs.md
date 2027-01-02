---
id: f-f544ee84
title: "Offer the verified input documents beside every SDK recipe that reads PDFs"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:40:54.983Z
---

# f-f544ee84 — Offer the verified input documents beside every SDK recipe that reads PDFs

## goal

Reproduce each displayed example without inventing matching input files or a three-page PDF.

## why

The source reads first.pdf, second.pdf or source.pdf, but the verified gallery currently shares only the output.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Share the execution input mapping and offer the same verified bytes in setup
- **Status**: review
- **DependsOn**: [f-4c30a14e]
- **Files**: `new:apps/docs/src/data/playground-inputs.service.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/server/build.script.ts`, `tools/scripts/docs/playground-output.script.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Share one binding of source file names to verified corpus or the language-specific repeat result. Never distribute unverified bytes.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts` and check source names and links per operation."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `b2fc118bbad4`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts` and check source names and links per operation.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":556487,"agent":"gpt-6.3-astra","at":"2026-12-31T04:40:59.280Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-f544ee84-all/sdk-inputs","wallMs":556487}
