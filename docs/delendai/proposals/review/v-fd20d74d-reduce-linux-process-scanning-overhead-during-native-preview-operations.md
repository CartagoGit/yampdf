---
id: v-fd20d74d
title: "Reduce Linux process scanning overhead during native Preview operations"
kind: perf
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T02:43:24.501Z
---

# v-fd20d74d — Reduce Linux process scanning overhead during native Preview operations

## goal

Keep process ownership and cancellation precise without repeatedly reading unrelated process environments.

## why

A local 1.25 second idle child caused approximately 135 million characters of procfs reads and almost a CPU second in its native monitor. This inflates cold builds and concurrent render costs.

## non-goals

- Do not weaken signal, cancellation, timeout or ownership checks. Do not change the PDF API or ship a process daemon.

## slices

- global_gate: none

### S1 — Avoid repeated reads of unrelated Linux process environments during ownership sweeps
- **Status**: review
- **Files**: `libs/native/native.helper.ts`, `tools/scripts/rust/native.helper.spec.ts`
- **Gate**: type
- **Decisions**: Use process start times and verified ownership identities, preserve detached-session tracking, and recheck ownership before signaling. Keep the existing observation and deadline intervals.
- acceptance:
  - "Run `bun test tools/scripts/rust/native.helper.spec.ts` including Linux cancellation and worker lifecycle coverage."
  - "Run `bun test apps/preview/tests/preview.spec.ts -t 'native auxiliary'` including detached sessions and inherited pipes."
  - "Measure a fixed idle child using `bun` against the previous and current monitor on the same host, then run `bun run validate`."
- shipped-in: `6596871341d8`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/rust/native.helper.spec.ts` including Linux cancellation and worker lifecycle coverage.
- Run `bun test apps/preview/tests/preview.spec.ts -t 'native auxiliary'` including detached sessions and inherited pipes.
- Measure a fixed idle child using `bun` against the previous and current monitor on the same host, then run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":381343,"agent":"gpt-6.3-astra","at":"2026-12-31T02:43:29.977Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-fd20d74d-all/proc-scan","wallMs":381343}
