---
id: c-c97887d2
title: "Record the verified public npm receipt for YamPdf 0.11.10"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T06:02:34.706Z
shipped-in:
  - "5d6a63ac33ca599f5fab39c576eb2b3de6859bc1"
---

# c-c97887d2 — Record the verified public npm receipt for YamPdf 0.11.10

## goal

Record the exact public yampdf 0.11.10 registry artifact, attestation and component release attachment in the shared distribution ledger after successful OIDC publication.

## why

Protected promotion #56 released v0.29.0 at 576fd38866553fbbf3cbfca8ae78238ef88fb3a7 and authorized npm run 49472142565 for ts/v0.11.10. The docs, CLI and subsequent benchmarks must read the same independently validated immutable version receipt.

## non-goals

- Publish, move an npm tag manually, deploy Pages, or record any other registry.
- Change history for an earlier public package or accept an absent or mismatched release attachment.

## slices

- global_gate: none

### S1 — Verify and retain the exact 0.11.10 npm receipt and current lifecycle observations
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.29.0 ts/v0.11.10 49472142565 1` verifies GitHub Actions provenance, tarball integrity and component Release attachment and repeats byte-for-byte."
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` proves the immutable receipt and shared distribution projections without erasing any previous version."
  - "`bun run typecheck` and `bun run validate` pass and the public registry reports the correct highest available lifecycle tag before the receipt is delivered."
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-npm.spec.ts @3e08384
- ledger: {"activeMs":227823,"agent":"gpt-6-luna","at":"2026-12-15T06:14:06.823Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-c97887d2-S1/record-npm-0-11-10","wallMs":227823}
- shipped-in: `9c27e8398fcd`
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-npm.spec.ts @3e08384
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-npm.spec.ts @3e08384
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-npm.spec.ts @3e08384
- review-log: approved by mai-code-2-flash — verified at 5d6a63ac33ca, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 3/3: (1) Exact command passed and verified the existing 0.11.10 receipt. Durable workflow.json records run 49472142565 attempt 1, success, headSha 576fd38866553fbbf3cbf… (2) Executed in the isolated Mai review unit: 21 tests passed, 0 failed. Exact diff preserves 0.11.9 in lastPublishedVersion and the versions ledger while adding 0… (3) bun run typecheck passed; bun run validate reported PASS. Public dist-tags show latest 0.11.10 and prealpha 0.11.10; public-version.json reports 0.11.10. — Independent Mai review passed: delivered merge is present in HEAD ancestry, exact diff changes only releases/state.json, previous 0.11.9 evidence remains in history, 0.11.10 receipt matches public npm and run provenance, and focused gates pass.

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.29.0 ts/v0.11.10 49472142565 1` verifies GitHub Actions provenance, tarball integrity and component Release attachment and repeats byte-for-byte.
- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` proves the immutable receipt and shared distribution projections without erasing any previous version.
- `bun run typecheck` and `bun run validate` pass and the public registry reports the correct highest available lifecycle tag before the receipt is delivered.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T06:02:44.677Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-c97887d2-all-G2/record-npm-0-11-10"}
