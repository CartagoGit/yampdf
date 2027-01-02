---
id: x-07b5c5e2
title: "Enable the DelendAI runner required for independent Batuta reviews"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:43:20.973Z
---

# x-07b5c5e2 — Enable the DelendAI runner required for independent Batuta reviews

## goal

Restore access to the runner for user-requested independent reviews, keeping provider selection and authentication outside the repository.

## why

The swarm preset explicitly disables orchestrator-runner. A read-only free review returns catalog_missing before a reviewer starts. A separate proposal queue refusal must remain distinguishable from a successful review.

## non-goals

- No credentials or provider settings, no blanket authorization of external services or purchased credits, no automatic approval and no changes to published lifecycle metadata.

## slices

- global_gate: none

### S1 — Expose the runner through the project runtime
- **Status**: review
- **Files**: `delendai.config.json`
- **Gate**: type
- **Decisions**: Use the existing plugin entry. Check the effective runtime in the owned checkout and verify that the repository still requires independent review. Avoid adding a second scheduler or any local secret.
- acceptance:
  - "Run `bun run validate` and verify the project configuration diff only enables the intended plugin."
  - "Run `delendai batuta start --help` and exercise a read-only review using the included quota. Record any separately blocked provider or queue with no fabricated verdict."
- shipped-in: `7df81eb7d267`

## acceptance

- Run `bun run validate` and verify the project configuration diff only enables the intended plugin.
- Run `delendai batuta start --help` and exercise a read-only review using the included quota. Record any separately blocked provider or queue with no fabricated verdict.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":243057,"agent":"gpt-6.3-astra","at":"2026-12-29T16:43:30.943Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-07b5c5e2-all/review-runner","wallMs":25237057}
