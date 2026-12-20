---
id: x-e7de1f0c
title: "Keep cumulative CI certification evidence bounded and reusable as history grows"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:05:41.538Z
shipped-in:
  - "9ab8fa445b40"
---

# x-e7de1f0c — Keep cumulative CI certification evidence bounded and reusable as history grows

## goal

Make exact cumulative certification reusable on metadata-only descendants even after thousands of commits, with compact verified evidence and bounded decoding rather than silently rerunning every surface.

## why

Actual protected release preparation source 1f47079edb2c07a7140771855b3e25c5572886e5 certified all six surfaces in run 50602479662 attempt1 and its artifact exists. Final frozen b1704f9b884b5ba2d2fd7607e5cf8db22062aadf differs solely in the release proposal metadata but workflow 50602709215 attempt1 reran all six surfaces; final receipt `retainedSha` null and 3604 changed paths for each surface. The previous actual certification ZIP is 6,337,048 bytes (GitHub artifact API) and decoded JSON about 13 MiB. `tools/scripts/ci/certification.script.ts` refuses archives above 4 MiB and decoded JSON above 16 MiB, and `loadBases` catches errors silently. Therefore this otherwise valid exact prior artifact cannot be reused under its own bound. Growing history duplicates coverage and changed paths across each surface, wasting CI minutes and risks failing historical evidence decoding. Existing exact six-surface release verification must remain strict. Actual repeated toolbox builds measured 154–199s each, three per full CI run, making this avoidable repeat material.

## non-goals

- Do not weaken candidate SHA, exact attempt/job, ancestor/surface coverage or no-false-green gates, accept untrusted archives, or merely remove resource bounds.
- Do not buy cache/runner credits, increase storage budget, publish any registry or deploy Pages; do not invalidate existing v1 tagged release proof verification.

## slices

- global_gate: none

### S1 — Bound and normalize compact cross-surface certification records
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `.github/workflows/pr.yml`, `docs/quality.md`
- **Gate**: type
- **Decisions**: Use a versioned lossless representation with SHA-256-validated aliases for repeated nested coverage and changed-path arrays. The probe evidence at /home/cartago/_projects/yampdf/.cache/yampdf/checkpoints/release-0.36.0/certification-dedup-size-probe.json records raw decoded v1 JSON 13,025,549 bytes; envelope-level dedup 6,288,863 bytes (gzip 3,427,122; 8 distinct shared values); nested string-array interning 809,025 bytes (gzip 336,252; two unique arrays; largest original array 456,661 bytes); both round trips are exact. Reproduce these measured cases and maintain exact source receipt semantics. Validate alias hash and declared length, cap compressed input, decoded envelope, unique payloads and reconstructed output before allocation or expansion; reject unknown versions and malformed references. Keep historical v1 reading compatible for tagged releases and preserve exact candidate/run/attempt/job/coverage identity and failure diagnostics. Never raise/remit the current archive bounds as the sole fix, and never retry nontransient API failures.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; reproduce an over-4-MiB authentic v1 artifact and a large graph, prove the versioned lossless representation stays within its declared encoded, decompressed, and reconstructed-size bounds, then verify exact round-trip values and original SHA-256 identity. Reject invalid alias hash/length, malformed or oversized envelopes, wrong candidate/ancestor, incomplete/forged coverage; retain explicit successful handling of historical v1 receipts and old noncompact records."
  - "Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`. Reproduce the actual 1f47079e to b1704f9b metadata-only descendant from the exact previous successful receipt, verify all six inherited surfaces and no unnecessary heavy jobs; record the compact artifact dimensions and fail-closed fallback for unsupported legacy evidence."
- shipped-in: `9ab8fa445b40`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- follow-up: x-45bf54bc
- review-log: requested_changes by gpt-5.6-luna — Independent Luna review is negative only for acceptance criterion 2. Source bounds/round-trip and hosted source certification are positive; do not approve until corrected history attribution has a successful metadata-only hosted descendant with zero heavy surfaces.; unmet: Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`. Reproduce the actual 1f47079e to b1704f9b metadata-only descendant from the exact previous successful receipt, verify all six inherited surfaces and no unnecessary heavy jobs; record the compact artifact dimensions and fail-closed fallback for unsupported legacy evidence. => Correct first-parent rejoin attribution: add regression for eb925ab12f42682e1e46a6f840bbaf249ed2a3c8 where combined merge diff is proposal-only, avoid duplicate state/proposal paths selecting already-certified surfaces, preserve ancestry/coverage safety, then rerun the exact metadata-only descendant. Evidence: compact-rejoin-duplicate-reproduction.json and compact-metadata-live-reselect.out.

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; reproduce an over-4-MiB authentic v1 artifact and a large graph, prove the versioned lossless representation stays within its declared encoded, decompressed, and reconstructed-size bounds, then verify exact round-trip values and original SHA-256 identity. Reject invalid alias hash/length, malformed or oversized envelopes, wrong candidate/ancestor, incomplete/forged coverage; retain explicit successful handling of historical v1 receipts and old noncompact records.
- Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`. Reproduce the actual 1f47079e to b1704f9b metadata-only descendant from the exact previous successful receipt, verify all six inherited surfaces and no unnecessary heavy jobs; record the compact artifact dimensions and fail-closed fallback for unsupported legacy evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1668171,"agent":"gpt-6-luna","at":"2026-12-20T09:05:47.829Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-e7de1f0c-all-G2/work","wallMs":4359171}
