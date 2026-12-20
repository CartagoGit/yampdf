---
id: x-e7de1f0c
title: "Keep cumulative CI certification evidence bounded and reusable as history grows"
kind: fix
status: ready
type: proposal
track: ci
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:05:41.538Z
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
- **Status**: pending
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `.github/workflows/pr.yml`, `docs/quality.md`
- **Gate**: type
- **Decisions**: Profile actual archived v1 receipt fields and exact ancestry duplication. Design a versioned compact wire representation (deduplicate proven graph coverage and changed paths across surfaces or reconstruct exact history coverage from repository graph, retaining required digests and record identity) with strict bounded parser and schema validation. Keep v1 reading compatible for existing tagged releases; any temporary increase must be finite, justified by actual legacy artifact size, never substitute for scalable compaction. Preserve original exact candidate SHA, source run/attempt, required jobs, selected/covered state, history and missing/failure diagnostics. Fail closed on malformed, oversized, wrong candidate/ancestor, incomplete/forged coverage. Emit concise reasons for unavailable retained evidence without logging sensitive information; bounded retry only for demonstrably transient GitHub API/artifact timing. Select metadata-only descendant from exact previous successful record and verify all six inherited proofs. Use actual candidate/source pair and a scalable synthetic graph fixture to reproduce old rejection and new bounded receipt size; record before/after encoded and decoded bytes and hosted elapsed/runner steps. Preserve release open/finish and historical proof compatibility; if representation needs a new module, amend scope officially.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; reproduce an over-4-MiB otherwise authentic v1 artifact and large graph, prove compact new output stays under declared bounds and exact candidate/job/coverage rejection cases remain green. Ensure historical v1 verification and old noncompact records remain handled explicitly."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`. Reproduce actual 1f47079e→b1704f9b metadata-only descendant with retained exact original receipt using offline fixture or equivalent bounded reproducible invocation; prove correct six inherited surfaces and no unnecessary heavy jobs under valid evidence. Qualify actual hosted transition with exact source and compact artifact, record dimensions and fail-closed fallback for any unsupported legacy receipt."

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; reproduce an over-4-MiB otherwise authentic v1 artifact and large graph, prove compact new output stays under declared bounds and exact candidate/job/coverage rejection cases remain green. Ensure historical v1 verification and old noncompact records remain handled explicitly.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`. Reproduce actual 1f47079e→b1704f9b metadata-only descendant with retained exact original receipt using offline fixture or equivalent bounded reproducible invocation; prove correct six inherited surfaces and no unnecessary heavy jobs under valid evidence. Qualify actual hosted transition with exact source and compact artifact, record dimensions and fail-closed fallback for any unsupported legacy receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-20T09:05:47.829Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-e7de1f0c-all-G2/work"}
