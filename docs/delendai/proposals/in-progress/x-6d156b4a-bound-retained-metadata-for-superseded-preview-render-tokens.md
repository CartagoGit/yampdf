---
id: x-6d156b4a
title: "Bound retained metadata for superseded Preview render tokens"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T20:35:34.669Z
---

# x-6d156b4a — Bound retained metadata for superseded Preview render tokens

## goal

Bound the Preview memory retained by superseded render sources while preserving the newest staged PDF and the exact last committed document.

## why

The staged record count and superseded PDF disposal are already bounded, but each older token can still keep the full input job, stylesheet and image evidence alive. Inspectors can read recent superseded metadata, so keep that behavior when it fits the budget and keep the usual stale commit response when large metadata has been evicted.

## non-goals

- Keep the existing per-request JSON and latest-stage allowance. Preserve the staged PDF publication and Viewer contract. Do not retain superseded projection deadlines or cancellation signals.

## slices

- global_gate: none

### S1 — Evict oversized stale inspector data while keeping token identity
- **Status**: pending
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the latest staged candidate in full and a small bounded FIFO of superseded tokens. Limit retained superseded inspector data to 16 MiB of UTF-8 bytes and retain recent small metadata unchanged. Evict old metadata before newer metadata and retain a lightweight token for the existing stale commit response. Drop superseded PDF data and request ownership.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` verifies that two individually allowed large metadata responses evict the oldest once the aggregate cap is exceeded, that stale commit diagnostics survive, and that the exact previous and latest PDF bytes and small metadata remain intact."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @554541f

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --bail` verifies that two individually allowed large metadata responses evict the oldest once the aggregate cap is exceeded, that stale commit diagnostics survive, and that the exact previous and latest PDF bytes and small metadata remain intact.
- `bun run typecheck` and `bun run validate` exit 0.
