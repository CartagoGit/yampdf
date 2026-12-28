---
id: x-8e01aa03
title: "Prove public NuGet consumption from the exact component source"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:59:44.633Z
---

# x-8e01aa03 — Prove public NuGet consumption from the exact component source

## goal

Run the live distribution matrix with the certified NuGet component fixtures and manifest even when the checkout has advanced.

## why

The matrix invokes the .NET consumer from its own checkout. A later manifest can cause an unrelated failure, and an unchanged manifest currently allows a proof to name the wrong source revision.

## non-goals

- No change to the SDK, package versions, publishing, or registry receipt formats.

## slices

- global_gate: none

### S1 — Read the certified NuGet consumer inputs and verify the proof commit
- **Status**: review
- **Files**: `tools/scripts/package/dotnet-default-proof.script.ts`, `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`
- **Gate**: type
- **Decisions**: Pass the existing planned component commit into the consumer. Read tracked inputs directly from Git at that commit, without creating a checkout. Require its exact identity in matrix admission and keep the prior standalone entry point.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with a substituted .NET source SHA."
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.47.0 --live --component=dotnet --output=CHECKPOINT_JSON` from a later checkout and verify the isolated proof identifies the exact component release."
  - "Run `bun run validate`."
- shipped-in: `55905c865b4d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with a substituted .NET source SHA.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.47.0 --live --component=dotnet --output=CHECKPOINT_JSON` from a later checkout and verify the isolated proof identifies the exact component release.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":95000,"agent":"gpt-6.2-sol","at":"2026-12-28T01:59:52.276Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-8e01aa03-all/dotnet-matrix-exact-source","wallMs":95000}
