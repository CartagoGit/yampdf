---
id: x-739771d5
title: "keep release classification stable across generated version adoption"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:08:50.850Z
shipped-in:
  - "923eca5107ae"
---

# x-739771d5 — keep release classification stable across generated version adoption

## goal

Exclude generated release-projected version literals from implementation and package classification hashes while retaining exact build-input evidence.

## why

After dependency adoption, prepare rewrites generated binding constants and replay classifies the same source as implementation-changed instead of adopts-dependency.

## non-goals

- No generated-note edits
- No weakening of buildInputHash or artifact evidence
- No release/tag/publish changes

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/version_files.service.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/fingerprint.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves generated version literals are normalized only for implementation/package classification, buildInputHash remains sensitive, and prepare/replay preserves dependency-adoption classification."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/fingerprint.spec.ts @39a4924
- ledger: {"activeMs":790655,"agent":"gpt-5.6-luna","at":"2026-12-14T20:22:05.655Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-739771d5-all/release-fingerprint-drift","wallMs":790655}
- shipped-in: `923eca5107ae`
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/fingerprint.spec.ts @39a4924
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/fingerprint.spec.ts @39a4924
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/fingerprint.spec.ts @39a4924
- review-log: approved by mai-code-2-flash — verified at 923eca5107ae, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 1/1: (1) Ran exact pair in G90:38 pass,0 fail,256 expect() calls, exit0 in19.50s. Candidate923eca5107ae is ancestor of G90 HEAD. — Gate none. Fingerprint/baseline pair green38/38. Candidate ancestry verified.

## acceptance

- `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves generated version literals are normalized only for implementation/package classification, buildInputHash remains sensitive, and prepare/replay preserves dependency-adoption classification.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T20:08:55.703Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-739771d5-all/release-fingerprint-drift"}
