---
id: x-5166f8cf
title: "Recover exact certified NuGet publication after registry indexing timeout"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:36:14.367Z
---

# x-5166f8cf — Recover exact certified NuGet publication after registry indexing timeout

## goal

Record the original immutable NuGet upload after eventual public indexing when its hosted observation attempt timed out, preserving exact private and actual public consumer evidence.

## why

Run 50699919096 attempt 1 built and qualified the exact dotnet/v0.2.9 archive, exchanged the trusted identity, and timed out waiting for registry indexing. NuGet gallery explicitly showed pending indexing and subsequently the flat-container published exact repository-signed content. Rebuilding an archive or repeating the upload is unnecessary and may differ in generated package content.

## non-goals

- No direct registry write, package modification, permission relaxation or fabricated successful workflow attempt. Preserve normal same-attempt recorder admission and prior independent receipts.

## slices

- global_gate: none

### S1 — Admit original failed-observation workflow and exact fresh public proof
- **Status**: review
- **DependsOn**: [f-ac54caa2]
- **Files**: `tools/scripts/release/engine/record-nuget.script.ts`, `tools/scripts/release/engine/tests/record-nuget.spec.ts`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use explicit recovery CLI option only for certified exact workflow run with terminal publish failure after successful candidate, qualification, preflight and OIDC, with the exact bounded observation failure reason in hosted logs. Verify original candidate ZIP GitHub digest, run/attempt/source, exact inventory, all original bytes against local admitted candidate, and original same-attempt private proof artifact. Independently re-observe repository-signed public package exact member content and validate fresh historical ordinary clean-container proof against signed archive SHA, cold/warm network and actual operations. Store recovery evidence explicitly and preserve monotonic ledger/idempotence. Separate follow-up improves publication polling duration and redacted first upload failure diagnostics.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-nuget.spec.ts` with normal and failed-observation recovery, mutated run, step, artifact and fresh proof rejection."
  - "Run read-only `bun tools/scripts/release/engine/record-nuget.script.ts` with exact original artifact and public proof, then record in this owned unit and rerun idempotently; run `bun run typecheck`, `bun run validate` and `git diff --check`. Require actual public signed identity and fresh clean-container PDF proof before ledger update."
- shipped-in: `b8e343a4d435`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-nuget.spec.ts` with normal and failed-observation recovery, mutated run, step, artifact and fresh proof rejection.
- Run read-only `bun tools/scripts/release/engine/record-nuget.script.ts` with exact original artifact and public proof, then record in this owned unit and rerun idempotently; run `bun run typecheck`, `bun run validate` and `git diff --check`. Require actual public signed identity and fresh clean-container PDF proof before ledger update.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":244991,"agent":"gpt-6.2-sol","at":"2026-12-21T00:40:25.991Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-5166f8cf-all/nuget-indexing-recovery","wallMs":244991}
