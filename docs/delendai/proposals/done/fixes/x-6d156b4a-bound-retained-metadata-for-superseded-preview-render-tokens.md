---
id: x-6d156b4a
title: "Bound retained metadata for superseded Preview render tokens"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T20:35:34.669Z
shipped-in:
  - "ddae4525509855a571a0b83a22fbb5d1eef4f342"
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
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the latest staged candidate in full and a small bounded FIFO of superseded tokens. Limit retained superseded inspector data to 16 MiB of UTF-8 bytes and retain recent small metadata unchanged. Evict old metadata before newer metadata and retain a lightweight token for the existing stale commit response. Drop superseded PDF data and request ownership.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` verifies that two individually allowed large metadata responses evict the oldest once the aggregate cap is exceeded, that stale commit diagnostics survive, and that the exact previous and latest PDF bytes and small metadata remain intact."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @554541f
- ledger: {"activeMs":50719,"agent":"gpt-6.2-sol","at":"2026-12-11T21:14:28.719Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-6d156b4a-S1/retain-bounded-superseded-stage-metadata","wallMs":50719}
- shipped-in: `a7249109067b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @554541f
- review-log: approved by gpt-6-luna — verified at ddae45255098, validate exit 0 and tests 49/49 claimed, no recorded run cited; acceptance 2/2: (1) full preview.spec.ts passes 49/49 (2442 expectations) at exact delivery in isolated pinned toolbox; exact focused test passes 1/1 with 18 expectations and cove… (2) both exact-delivery commands exited 0; typecheck log is clean and validator ends `validate: PASS`. — Independent review passed at exact delivery merge ddae4525509855a571a0b83a22fbb5d1eef4f342. The earlier criterion-evidence failure at 554541ff is superseded by exact-SHA full suite 49/49, focused scenario 1/1, typecheck 0 and validate 0. Pinned rendering engine was verified inside isolated toolbox with private PID namespace and network disabled. Receipt: .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/release/x-6d156b4a.json. No finish or publish.
- review-attribution: gpt-6.2-sol from commit ddae45255098 names refs/heads/wip/implement/gpt-6.2-sol/x-6d156b4a-S1/retain-bounded-superseded-stage-metadata (ddae4525509855a571a0b83a22fbb5d1eef4f342), opened by gpt-6-luna

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --bail` verifies that two individually allowed large metadata responses evict the oldest once the aggregate cap is exceeded, that stale commit diagnostics survive, and that the exact previous and latest PDF bytes and small metadata remain intact.
- `bun run typecheck` and `bun run validate` exit 0.
