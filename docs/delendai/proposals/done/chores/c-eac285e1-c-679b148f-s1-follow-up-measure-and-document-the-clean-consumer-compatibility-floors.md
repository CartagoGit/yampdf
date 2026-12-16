---
id: c-eac285e1
title: "c-679b148f S1 follow-up: Measure and document the clean-consumer compatibility floors"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-13
follows: c-679b148f S1
shipped-in:
  - "e1f8de5918b094c0bc626656da119bc8571baa1e"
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
- **Status**: done
- **Files**: `product/yampdf/bindings/go/go.mod`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `product/yampdf/bindings/dotnet/smoke/Consumer.csproj`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/package/language-runtime-provision.service.ts`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes. — proven by tools/scripts/package/registry-candidate.spec.ts"
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @653f8b7
- ledger: {"activeMs":1053852,"agent":"gpt-6.2-sol","at":"2026-12-13T11:08:21.852Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-eac285e1-S1/c-679b148f-s1-follow-up-measure-and-document-the","wallMs":5972852}
- shipped-in: `8ccfed84b500`
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @653f8b7
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @653f8b7
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @653f8b7
- review-log: approved by mai-code-2-flash — verified at e1f8de5918b0, validate exit 0 and tests 19/20 claimed, no recorded run cited; acceptance 1/1: (1) Proven by the spec first: bun test tools/scripts/package/registry-candidate.spec.ts --bail exited 0 with 19 pass / 0 fail / 1 skip (Maven rehearsal, needs the … — spec 19/0/1 skip; rehearsed Go (oldest+current same checksums, runtimes recorded) and NuGet (.NET 8/10/11 same checksum, runtimes recorded) at delivery e1f8de5918b0

## acceptance

- `bun tools/scripts/package/registry-candidate.script.ts --rehearse` reports the same Go/VCS and NuGet archive checksums for tested oldest and current consumers and records corresponding runtimes.
