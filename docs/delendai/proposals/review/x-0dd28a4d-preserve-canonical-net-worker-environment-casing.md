---
id: x-0dd28a4d
title: "Preserve canonical .NET worker environment casing"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:23:22.313Z
---

# x-0dd28a4d — Preserve canonical .NET worker environment casing

## goal

Make generated .NET worker environment projection match the policy's strict Unix and canonical Windows casing contract.

## why

The generated helper currently compares keys case-insensitively on every platform and preserves incoming casing, unlike the existing policy expectation.

## non-goals

- No SDK transport redesign
- No registry publication

## slices

- global_gate: none

### S1 — Align generated casing projection
- **Status**: review
- **Files**: `tools/scripts/bindings/worker-environment.script.ts`, `product/yampdf/bindings/dotnet/src/WorkerEnvironment.g.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `product/yampdf/bindings/go/client_test.go`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` and `bun run validate` pass, the .NET package smoke verifies strict Unix keys, and the shared Windows child fixture verifies canonical `SystemRoot` casing for the .NET sentinel; hosted package validation remains required."
- shipped-in: `37ceb343a29e`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `bun run typecheck` and `bun run validate` pass, the .NET package smoke verifies strict Unix keys, and the shared Windows child fixture verifies canonical `SystemRoot` casing for the .NET sentinel; hosted package validation remains required.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":2537363,"agent":"gpt-5.6-luna","at":"2026-12-14T13:23:28.139Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-0dd28a4d-all/dotnet-casing-parity","wallMs":11556224}
