---
id: x-476ccab6
title: "Fix installed .NET worker environment fixture"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:15:33.820Z
---

# x-476ccab6 — Fix installed .NET worker environment fixture

## goal

Make the Windows installed .NET worker-environment fixture exercise the packaged generated policy without stale type names.

## why

The hosted package restored successfully, but the smoke fixture reflected the obsolete WorkerEnvironmentProjection name and failed before launching the worker.

## non-goals

- No production transport change
- No registry publication

## slices

- global_gate: none

### S1 — Correct packaged .NET fixture
- **Status**: review
- **Files**: `product/yampdf/bindings/dotnet/smoke/Program.cs`, `.github/workflows/native-consumer.yml`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`dotnet pack` and the Windows native-consumer installed .NET environment step pass with the packaged YamPdf version and explicit synthetic worker."
- shipped-in: `9ceaf5832739`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- ledger: {"activeMs":230509,"agent":"gpt-5.6-luna","at":"2026-12-14T13:18:28.491Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-476ccab6-S1/dotnet-fixture-repair","wallMs":1544509}

## acceptance

- `dotnet pack` and the Windows native-consumer installed .NET environment step pass with the packaged YamPdf version and explicit synthetic worker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T13:15:38.583Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-476ccab6-all/dotnet-fixture-repair"}
