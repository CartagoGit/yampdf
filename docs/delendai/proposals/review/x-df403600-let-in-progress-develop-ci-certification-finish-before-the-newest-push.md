---
id: x-df403600
title: "Let in-progress develop CI certification finish before the newest push"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T04:51:01.491Z
---

# x-df403600 — Let in-progress develop CI certification finish before the newest push

## goal

Preserve completed functional evidence across rapid develop commits while retaining exact certification for the newest effective tree.

## why

GitHub Actions cancelled the in-progress retry 48930236761 when the proposal-only develop commit 7cd43e4a started run 48932222883. The cancelled Preview and core jobs had each run for over eight minutes. The cumulative selector correctly scheduled those surfaces again, but the completed work in the cancelled jobs could not certify any candidate.

## non-goals

- Keep cumulative ancestry and exact release certification semantics unchanged.
- Keep obsolete pull-request runs cancelable and intermediate develop pushes coalescible.
- No use of skipped or cancelled jobs as successful evidence.

## slices

- global_gate: none

### S1 — Coalesce develop pushes without cancelling the active certifier
- **Status**: review
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: Keep the existing per-ref concurrency group. Conditionally cancel active runs only for pull_request events; use GitHub Actions' single-pending default for develop pushes. Teach the existing workflow audit to require this exact policy and retain the current cumulative evidence tests for completed and cancelled ancestors.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and checks the conditional workflow policy and both cumulative ancestry scenarios. A controlled local mutation back to unconditional cancellation causes the policy check to fail."
  - "`bun test tools/scripts/ci/ --bail`, `bun run typecheck`, and `bun run validate` exit 0. Record naturally occurring adjacent pushes after integration when available without generating extra pushes just to exercise scheduling."
- ledger: {"activeMs":77411,"agent":"gpt-6.2-sol","at":"2026-12-12T05:08:30.411Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-df403600-S1/preserve-active-develop-ci","wallMs":77411}
- shipped-in: `931e0b5f7bc4`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` exits 0 and checks the conditional workflow policy and both cumulative ancestry scenarios. A controlled local mutation back to unconditional cancellation causes the policy check to fail.
- `bun test tools/scripts/ci/ --bail`, `bun run typecheck`, and `bun run validate` exit 0. Record naturally occurring adjacent pushes after integration when available without generating extra pushes just to exercise scheduling.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T04:51:04.133Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-df403600-all-G3/work"}
