---
id: x-fc2a13e4
title: "Bound Preview JSON upload time and staged PDF retention"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:56:16.446Z
---

# x-fc2a13e4 — Bound Preview JSON upload time and staged PDF retention

## goal

The local Preview host bounds ordinary JSON body reads and promptly releases superseded staged PDF buffers.

## why

Source audit confirmed ordinary JSON reads were size-limited with no default upload deadline, and a newer staged render invalidated older tokens while still retaining their complete PDFs.

## non-goals

- Keep the existing maximum PDF size and explicit merge deadline. Preserve final PDF identity and the existing diagnostic for superseded staged tokens.

## slices

- global_gate: none

### S1 — Apply default body-read timeouts and keep only current staged PDF bytes
- **Status**: pending
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/request-json.service.ts`, `apps/preview/tests/preview.spec.ts`, `new:apps/preview/tests/request-json.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the finite JSON intake deadline independently of rendering. Retain the existing explicit merge deadline. Drop superseded PDF buffers while preserving lightweight token metadata and the existing stale-session response.
- acceptance:
  - "`bun test apps/preview/tests/request-json.spec.ts` proves healthy, cancelled and timed-out JSON reads."
  - "`bun test apps/preview/tests/preview.spec.ts --test-name-pattern "stale"` and `bun test apps/preview/tests/merge-session.spec.ts` prove prior final publication and stale-token behavior."
- criterion-evidence: 1 fail apps/preview/tests/request-json.spec.ts @815ed17
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @815ed17
- ledger: {"activeMs":296751,"agent":"gpt-6.2-sol","at":"2026-12-11T08:05:45.751Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-fc2a13e4-S1/bound-preview-request-intake-and-pdf-retention","wallMs":296751}
- shipped-in: `4aa7d81f35d2`

## acceptance

- `bun test apps/preview/tests/request-json.spec.ts` proves healthy, cancelled and timed-out JSON reads.
- `bun test apps/preview/tests/preview.spec.ts --test-name-pattern "stale"` and `bun test apps/preview/tests/merge-session.spec.ts` prove prior final publication and stale-token behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:56:20.579Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-fc2a13e4-all/bound-preview-intake-and-staged-memory"}
