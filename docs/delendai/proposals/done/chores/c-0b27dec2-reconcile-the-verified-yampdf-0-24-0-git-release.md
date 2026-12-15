---
id: c-0b27dec2
title: "Reconcile the verified YamPdf 0.24.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:04:22.832Z
shipped-in:
  - "0c37e2a360852677471bc62d34931c5e1eb85356"
---

# c-0b27dec2 — Reconcile the verified YamPdf 0.24.0 Git release

## goal

Include the validated main promotion in develop and record the exact Git tag, component versions and release provenance.

## why

Protected promotion #51 merged develop eb793a6b87a70dc8bb4d0748145d48b57d42ac91 into main 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 after exact successful PR certification. Record the release after verifying the annotated tag and linked GitHub Release notes.

## non-goals

- Creating or moving tags within the reconciliation unit.
- Changing component versions, lifecycle stage or registry publication receipts.

## slices

- global_gate: none

### S1 — Follow the certified main promotion and record the Git receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Verify v0.24.0 independently against the remote main promotion. Include the exact promoted commit in the owned unit and use the Release Engine record command. Preserve registry fields. Record public npm evidence separately after registry attestation.
- acceptance:
  - "`git merge-base --is-ancestor 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 HEAD` proves the unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 --tag=v0.24.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte."
  - "`bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger."
- shipped-in: `0c37e2a36085`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0c37e2a36085, validate exit 0 and tests 165/165 claimed, no recorded run cited; acceptance 3/3: (1) Verified in the isolated Mai Code 2 Flash unit: merge-base exit 0; unit HEAD contains merge 254b63fee575a0e02664fb119483863390596d34, and PR 51 merge commit is… (2) Inspected record.script.ts: refuses mismatched tag/revision, loads the registry at the tagged revision, initializes components from existing ledger publication… (3) CI run 49331479024 for delivered merge 254b63fee575a0e02664fb119483863390596d34 passed: local validate reported PASS and the typecheck step and gate completed … — Independent review approved S1 on the exact shipped-in commit 0c37e2a360852677471bc62d34931c5e1eb85356, delivered as merge 254b63fee575a0e02664fb119483863390596d34. Verified promoted 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 is an ancestor of the unit HEAD (merge-base exit 0), PR 51 is merged at 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7, annotated v0.24.0 dereferences to 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7, and the GitHub release is published non-draft/pre-release. The ledger records v0.24.0 and component versions at the exact promoted revision while preserving published ts 0.11.6 and its 0.11.6 receipt; no 0.11.7 publication or registry advancement is present. Run 49330343267 failed only at registry-candidate stage-candidate before artifact upload because npm-native-smoke could not find managed browser linux-x64-glibc, and plan/publish jobs were skipped. CI run 49331479024 at the delivered merge passed validate, typecheck, 165/165 Release Engine tests, and 19/19 registry-candidate verification tests. The record engine verifies tag/revision equality, loads the tagged revision registry, preserves existing publication fields, and baseline tests cover repeated byte-for-byte recording.

## acceptance

- `git merge-base --is-ancestor 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 HEAD` proves the unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 --tag=v0.24.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte.
- `bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":254407,"agent":"gpt-6-luna","at":"2026-12-14T16:04:27.439Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-0b27dec2-all-G2/record-prealpha-0-24-0","wallMs":254407}
