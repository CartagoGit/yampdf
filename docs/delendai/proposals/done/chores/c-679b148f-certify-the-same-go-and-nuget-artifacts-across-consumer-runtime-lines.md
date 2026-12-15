---
id: c-679b148f
title: "Certify the same Go and NuGet artifacts across consumer runtime lines"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T19:58:05.837Z
shipped-in:
  - "27756f0d8556"
---

# c-679b148f — Certify the same Go and NuGet artifacts across consumer runtime lines

## goal

Publish a truthful Go and .NET consumer range based on clean installation of the same packaged SDK on legacy and current versions.

## why

The current Go manifest requires Go 1.26 and the .NET package targets net10.0. The exact local registry receipts cover the pinned Go 1.27.5 and .NET SDK 10.0.405 in Linux x64 glibc. The runtime matrix lists older and current consumer evidence for TypeScript, Python, PHP and Java, but currently has no Go or .NET runtime lines. f-c731a815 left these two SDK matrices for follow-up.

## non-goals

- One published package version per consumer runtime
- Advertising every past or future runtime as compatible
- Changing registry publication state based on a local rehearsal

## slices

- global_gate: none

### S1 — Measure and document the clean-consumer compatibility floors
- **Status**: done
- **Files**: `product/yampdf/bindings/go/go.mod`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `product/yampdf/bindings/dotnet/smoke/Consumer.csproj`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/package/language-runtime-provision.service.ts`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: Derive the consumer floors from the actual compiler input and application target, verify them with installed artifact smokes, and only widen the manifests where API checks and the exact offline consumer prove the lower floor. Keep the Go module version and NuGet version independent of the consuming SDK version.
- acceptance:
  - "`bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes."
  - "`bun run validate` passes and the public support matrix distinguishes verified runtimes and platforms from planned coverage."
- ledger: {"activeMs":478046,"agent":"gpt-6.2-sol","at":"2026-12-12T20:30:47.046Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-679b148f-S1/certify-the-same-go-and-nuget-artifacts-across","wallMs":478046}
- shipped-in: `27756f0d8556`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- follow-up: c-eac285e1
- review-log: requested_changes by mai-code-2 — Requested changes: prepare and verify the locally prepared Go and NuGet archive receipts, then rerun --rehearse so oldest/current consumers and exact checksums are recorded.; unmet: `bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes. => Current --rehearse output reports go=blocked and dotnet=blocked: Missing locally prepared archive and consumer receipt; it does not report stable Go/NuGet archive checksums or runtime consumer rows.

## acceptance

- `bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes.
- `bun run validate` passes and the public support matrix distinguishes verified runtimes and platforms from planned coverage.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T19:58:10.954Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-679b148f-all/work"}
