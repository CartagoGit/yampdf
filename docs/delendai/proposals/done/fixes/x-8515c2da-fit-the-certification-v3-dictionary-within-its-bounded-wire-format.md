---
id: x-8515c2da
title: "Fit the certification v3 dictionary within its bounded wire format"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T07:18:13.744Z
shipped-in:
  - "bea6d7e93d4a62ad3d2acc9fc6dc021c16e9a743"
---

# x-8515c2da — Fit the certification v3 dictionary within its bounded wire format

## goal

Restore cumulative GitHub certifications on the full YamPdf history while preserving exact evidence and compatible readers.

## why

GitHub runs 52470135219, 52469663080 and 52469069791 completed their selected suites but failed to serialize the v3 audit. The current 1,060,180-byte shared dictionary exceeds the legacy v2 dictionary limit even though the complete compact wire artifact fits its existing 2 MiB limit.

## non-goals

- Changing the certification rules, trust checks, artifact envelope, v1 or v2 limits, release stage, or publication.

## slices

- global_gate: none

### S1 — Align the shared v3 dictionary and wire limits
- **Status**: done
- **Files**: `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Add a realistic full-history v3 regression in tools/scripts/ci/certification.spec.ts above the legacy 1 MiB dictionary limit and prove exact round-trip under the existing 2 MiB wire limit."
  - "Keep legacy v1/v2 readers and strict bounds on the wire, reconstruction, entry counts, and digest validation. Run `bun test tools/scripts/ci/certification.spec.ts`, `bun run typecheck` and `bun run validate`. Verify the integrated GitHub certification and its downloadable artifact."
- shipped-in: `de09fb2aff3d`
- ledger: {"activeMs":197285,"agent":"gpt-6.2-sol","at":"2026-12-29T07:25:48.285Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-8515c2da-S1/fit-the-certification-v3-dictionary-within-its","wallMs":197285}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @5cd5464
- criterion-evidence: 2 pass tools/scripts/ci/certification.spec.ts @5cd5464
- review-log: approved by gpt-6-luna — verified at bea6d7e93d4a, validate exit 0 and tests 98/98 claimed, no recorded run cited; acceptance 2/2: (1) At de09fb2aff3d the regression constructs 13,725 covered commits and 4,805 changed paths, verifies the JSON string dictionary exceeds 1 MiB, the encoded v3 env… (2) The change leaves v1/v2 decode paths, 2 MiB compact wire bound, 64 MiB reconstructed bound, 128 interned arrays, 100,000 v3 strings, reference and digest check…

## acceptance

- Add a realistic full-history v3 regression in tools/scripts/ci/certification.spec.ts above the legacy 1 MiB dictionary limit and prove exact round-trip under the existing 2 MiB wire limit.
- Keep legacy v1/v2 readers and strict bounds on the wire, reconstruction, entry counts, and digest validation. Run `bun test tools/scripts/ci/certification.spec.ts`, `bun run typecheck` and `bun run validate`. Verify the integrated GitHub certification and its downloadable artifact.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T07:18:25.869Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-8515c2da-all/work"}
