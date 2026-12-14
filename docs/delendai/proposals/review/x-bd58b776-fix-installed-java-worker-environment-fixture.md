---
id: x-bd58b776
title: "Fix installed Java worker environment fixture"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:45:24.856Z
---

# x-bd58b776 — Fix installed Java worker environment fixture

## goal

Make the installed Java worker environment fixture compile against the current transport API and prove package execution.

## why

The hosted installed Java consumer still calls a removed projectWorkerEnvironment helper, so the package never executes its environment probe.

## non-goals

- No Java transport redesign
- No registry publication

## slices

- global_gate: none

### S1 — Repair Java installed environment smoke
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `tools/scripts/package/java-sdk-smoke.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and `bun tools/scripts/package/java-sdk-smoke.script.ts --installed-environment` compile and execute the packaged Java consumer with separate logs and explicit synthetic worker."
- ledger: {"activeMs":125123,"agent":"gpt-5.6-luna","at":"2026-12-14T13:50:04.123Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-bd58b776-S1/java-fixture-repair","wallMs":125123}
- shipped-in: `9db1b02e1bdd`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and `bun tools/scripts/package/java-sdk-smoke.script.ts --installed-environment` compile and execute the packaged Java consumer with separate logs and explicit synthetic worker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T13:45:29.342Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-bd58b776-all/java-fixture-repair"}
