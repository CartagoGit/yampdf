---
id: x-3f67e2ad
title: "Normalize only verified native SDK evidence fields and require completed release assets on retry"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T20:21:20.312Z
shipped-in:
  - "a9df7955c57c50913a04d6bb66448ab5a4c280f1"
---

# x-3f67e2ad — Normalize only verified native SDK evidence fields and require completed release assets on retry

## goal

Keep native SDK public evidence deterministic and accept idempotent retries only when each existing release asset is completed and exact.

## why

Independent MAI Code 2 Flash review found the public evidence copied the private nested archiveEvidence object, so extra fields could enter signed evidence. The existing npm asset collision helper checks name and digest; the native retry path should also check uploaded state and length, as its new upload receipt already does.

## non-goals

- No GitHub release or registry mutation in this slice. No change to native capability or package format.

## slices

- global_gate: none

### S1 — Project the archive evidence fields and verify retry state
- **Status**: done
- **Files**: `tools/scripts/package/native-sdk-release.script.ts`, `tools/scripts/package/native-sdk-release.spec.ts`
- **Gate**: none
- **Decisions**: Construct the signed archive evidence only from verified source and fixed member digests. Keep the existing shared name and digest collision logic; require completed state and matching length in native attachment before treating an expected asset as already uploaded. Treat unexpected release asset metadata as a conflict.
- acceptance:
  - "Run `bun test tools/scripts/package/native-sdk-release.spec.ts` with extra private fields, incomplete/different-size existing assets, and identical completed retries. Run `bun run validate`."
- shipped-in: `a9df7955c57c`
- ledger: {"activeMs":90383,"agent":"gpt-6.2-sol","at":"2026-12-27T20:26:46.383Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f67e2ad-S1/verified-native-evidence","wallMs":90383}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/package/native-sdk-release.spec.ts @0ca0e64
- review-log: approved by gpt-6.3-astra — verified at a9df7955c57c, validate exit 0 and tests 82/82 claimed, no recorded run cited; acceptance 1/1: (1) Native SDK tests passed for allowlisted nested evidence, incomplete and wrong-size digest matches, exactly three verified assets and no upload for identical co… — Reviewed the shipped change and current CI workflow. 82 distinct package tests verified. 81 host passes, one missing JDK tool covered in the isolated offline toolbox with all nine Maven cases passing. No registry writes.

## acceptance

- Run `bun test tools/scripts/package/native-sdk-release.spec.ts` with extra private fields, incomplete/different-size existing assets, and identical completed retries. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T20:21:27.793Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3f67e2ad-all/work"}
