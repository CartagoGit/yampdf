---
id: x-3dc38fe9
title: "x-3a731da8 S2 follow-up: Publish worker-test readiness atomically and preserve parity failure diagnostics"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
follows: x-3a731da8 S2
shipped-in:
  - "1f0e7b470718c69d83db25d4f37a1e8dd70bd6c1"
---

# x-3dc38fe9 — x-3a731da8 S2 follow-up: Publish worker-test readiness atomically and preserve parity failure diagnostics

## goal

Deliver x-3a731da8 S2, which was added while x-3a731da8 was in review:

- `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --timeout 10000` and repeated focused runs prove readiness waits for a complete PID and the actual owned worker is no longer live after cancellation. A controlled delayed-marker fixture confirms incomplete readiness cannot advance the assertion.: S2 was added while x-3a731da8 was in review
- `bun run test:worker` uses the real parity path and provides the failing assertion and error context if an underlying suite reports a failure. Record the exact repeated test result and the deliberate bounded logging proof.: S2 was added while x-3a731da8 was in review
- `bun run typecheck` and `bun run validate` pass.: S2 was added while x-3a731da8 was in review

## why

A proposal in review never returns to work: x-3a731da8 S2 is delegated here (follow-up), so the rest of x-3a731da8 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-3a731da8: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Publish worker-test readiness atomically and preserve parity failure diagnostics
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/test/async-repeat.spec.ts`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --timeout 10000` and repeated focused runs prove readiness waits for a complete PID and the actual owned worker is no longer live after cancellation. A controlled delayed-marker fixture confirms incomplete readiness cannot advance the assertion. — proven by product/yampdf/bindings/ts/test/async-repeat.spec.ts"
  - "`bun run test:worker` uses the real parity path and provides the failing assertion and error context if an underlying suite reports a failure. Record the exact repeated test result and the deliberate bounded logging proof. — proven by product/yampdf/bindings/ts/test/async-repeat.spec.ts"
  - "`bun run typecheck` and `bun run validate` pass. — proven by product/yampdf/bindings/ts/test/async-repeat.spec.ts"
- criterion-evidence: 1 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 3 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- ledger: {"activeMs":396499,"agent":"gpt-6.2-sol","at":"2026-12-12T05:01:10.499Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3dc38fe9-S1/worker-readiness-and-parity-diagnostics","wallMs":2722499}
- shipped-in: `063a46752cde`
- criterion-evidence: 1 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 3 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 3 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 1 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- criterion-evidence: 3 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @89e56e7
- review-log: approved by gpt-6-luna — verified at 1f0e7b470718, validate exit 0 and tests 116/116 claimed, no recorded run cited; acceptance 3/3: (1) Exact source file blob at tested revision 063a46752cde60d79e2e85051602c2b29636c4bb matches delivered 1f0e7b470718c69d83db25d4f37a1e8dd70bd6c1. Focused log repo… (2) test:worker maps to worker-parity.script.ts; its tested source blob also matches delivered 1f0e7b470718c69d83db25d4f37a1e8dd70bd6c1. Same-revision retry passes… (3) Exact same-source blob comparison. Receipt reports typecheck exit 0 and validate exit 0; validate log ends validate: PASS. Logs: .cache/yampdf/checkpoints/audi… — Approve exact delivered merge 1f0e7b470718c69d83db25d4f37a1e8dd70bd6c1. Evidence is re-used only after matching both tested implementation blob IDs from 063a46752cde60d79e2e85051602c2b29636c4bb to the delivery. Counts 116/116 are the explicitly counted focused, repeated, TS and Python tests; PHP reported exit 0 without a numeric test count. The first parity attempt was an isolated trusted-cache setup failure, disclosed in the receipt; same-source retry passed. Review unit remains WIP.

## acceptance

- `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --timeout 10000` and repeated focused runs prove readiness waits for a complete PID and the actual owned worker is no longer live after cancellation. A controlled delayed-marker fixture confirms incomplete readiness cannot advance the assertion.
- `bun run test:worker` uses the real parity path and provides the failing assertion and error context if an underlying suite reports a failure. Record the exact repeated test result and the deliberate bounded logging proof.
- `bun run typecheck` and `bun run validate` pass.
