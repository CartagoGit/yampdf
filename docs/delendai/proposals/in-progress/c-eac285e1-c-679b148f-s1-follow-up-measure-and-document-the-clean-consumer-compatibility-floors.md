---
id: c-eac285e1
title: "c-679b148f S1 follow-up: Measure and document the clean-consumer compatibility floors"
kind: chore
status: in-progress
type: proposal
track: general
date: 2026-12-13
follows: c-679b148f S1
---

# c-eac285e1 — c-679b148f S1 follow-up: Measure and document the clean-consumer compatibility floors

## goal

Meet the criteria mai-code-2 found unmet in c-679b148f S1:

- `bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes.: Current --rehearse output reports go=blocked and dotnet=blocked: Missing locally prepared archive and consumer receipt; it does not report stable Go/NuGet archive checksums or runtime consumer rows.

## why

The review of c-679b148f S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-679b148f: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Measure and document the clean-consumer compatibility floors
- **Status**: pending
- **Files**: `product/yampdf/bindings/go/go.mod`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `product/yampdf/bindings/dotnet/smoke/Consumer.csproj`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/package/language-runtime-provision.service.ts`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes. — proven by tools/scripts/package/registry-candidate.spec.ts"
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @653f8b7

## acceptance

- `bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes.
