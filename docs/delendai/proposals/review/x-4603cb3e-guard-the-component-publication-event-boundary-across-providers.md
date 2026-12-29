---
id: x-4603cb3e
title: "Guard the component publication event boundary across providers"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:19:06.551Z
---

# x-4603cb3e — Guard the component publication event boundary across providers

## goal

Reject direct push and timer triggers on provider workflows while preserving the certified release dispatcher.

## why

A timer ban alone still permits unrelated pushes to trigger a publisher and the quality guide still advertises cron.

## non-goals

- No provider credentials or publishing permission changes.

## slices

- global_gate: none

### S1 — Enforce explicit provider dispatch and describe the release trigger
- **Status**: review
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `docs/quality.md`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Audit provider workflow events mechanically and keep the repository policy aligned with release-driven publication.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` against real workflows and a temporary direct-push mutation."
- shipped-in: `c3193ee21bca`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` against real workflows and a temporary direct-push mutation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":330003,"agent":"gpt-6.3-astra","at":"2026-12-29T21:19:19.997Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-4603cb3e-all/release-policy","wallMs":330003}
