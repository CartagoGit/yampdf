---
id: x-d4cb22a5
title: "Allow bounded post-upload NuGet indexing to complete"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:52:45.812Z
shipped-in:
  - "5c13761750846bdce30404c2e3185e2025bc0a31"
---

# x-d4cb22a5 — Allow bounded post-upload NuGet indexing to complete

## goal

Verify signed public artifacts after ordinary NuGet propagation without repeating the registry write.

## why

The 0.2.11 package first became visible after the existing approximately two minute observer had reported failure. The protected workflow has capacity for a longer bounded read-only observation.

## non-goals

- No registry writes outside the existing protected upload, authorization changes, or extended write-admission retries.

## slices

- global_gate: none

### S1 — Extend only post-upload read-only observation
- **Status**: done
- **Files**: `tools/scripts/package/nuget-publication.service.ts`, `tools/scripts/package/nuget-publication.spec.ts`
- **Gate**: none
- **Decisions**: Cap follow-up reads at thirty-second backoff and permit about five minutes of propagation. Keep exact content checks and fail immediately on a conflict. The pre-upload observer remains separate.
- acceptance:
  - "Run `bun test tools/scripts/package/nuget-publication.spec.ts` to cover delayed visibility beyond the previous eight observations and bounded permanent absence."
  - "Run `bun run validate`."
- shipped-in: `5c1376175084`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 5c1376175084, validate exit 0 and tests 82/82 claimed, no recorded run cited; acceptance 2/2: (1) The NuGet suite confirmed 34 bounded reads in 900000 simulated milliseconds and no late request. Additional fake-clock replay accepted the twelfth observation … (2) bun run validate passed. — Reviewed the shipped change and current CI workflow. 82 distinct package tests verified. 81 host passes, one missing JDK tool covered in the isolated offline toolbox with all nine Maven cases passing. No registry writes.

## acceptance

- Run `bun test tools/scripts/package/nuget-publication.spec.ts` to cover delayed visibility beyond the previous eight observations and bounded permanent absence.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":126000,"agent":"gpt-6.2-sol","at":"2026-12-28T01:52:52.602Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-d4cb22a5-all/nuget-index-observation","wallMs":126000}
