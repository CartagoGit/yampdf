---
id: x-476ccab6
title: "Fix installed .NET worker environment fixture"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:15:33.820Z
shipped-in:
  - "9ceaf5832739"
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
- **Status**: done
- **Files**: `product/yampdf/bindings/dotnet/smoke/Program.cs`, `.github/workflows/native-consumer.yml`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`dotnet pack` and the Windows native-consumer installed .NET environment step pass with the packaged YamPdf version and explicit synthetic worker."
- ledger: {"activeMs":47491,"agent":"gpt-5.6-luna","at":"2026-12-14T13:18:28.491Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-476ccab6-S1/dotnet-fixture-repair","wallMs":47491}
- shipped-in: `9ceaf5832739`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 9ceaf5832739, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) Both halves verified. (1) LOCAL `dotnet pack`: ran `/home/cartago/.dotnet/dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj --configuration Release … — Both criterion halves executed at the tree containing delivery 9ceaf5832739 (ancestor of origin/develop): local pack exit0 + CI .NET step success (plus the Go worker-environment step16 also green as bonus context). tests 2/2 = the two criterion commands (dotnet pack, CI step). Non-goals hold: the fixture relies on the installed worker environment only, no product code outside Program.cs/native-consumer.yml touched.

## acceptance

- `dotnet pack` and the Windows native-consumer installed .NET environment step pass with the packaged YamPdf version and explicit synthetic worker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T13:15:38.583Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-476ccab6-all/dotnet-fixture-repair"}
