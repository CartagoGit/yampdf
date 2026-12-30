---
id: v-e9664c41
title: "Reuse the verified synthetic JPEG across Docs and Preview certification"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:04:23.606Z
---

# v-e9664c41 — Reuse the verified synthetic JPEG across Docs and Preview certification

## goal

Skip a redundant Cargo test build for one 1387-byte JPEG when verifying the full corpus in consumer lanes.

## why

Docs job 162961770823 spent 32 seconds preparing fixtures after already building the worker. Core still needs to exercise the locked encoder.

## non-goals

- Do not reuse PDFs, skip manifest checks, or weaken core or release validation.

## slices

- global_gate: none

### S1 — Verify the cached JPEG against the checked-in manifest before generating every PDF
- **Status**: review
- **Files**: `.github/actions/build-docs/action.yml`, `.github/workflows/pr.yml`, `new:.github/actions/prepare-image-corpus/action.yml`, `tools/scripts/fixtures/image-corpus.script.ts`, `new:tools/scripts/fixtures/jpeg-source.service.ts`, `new:tools/scripts/fixtures/jpeg-source.spec.ts`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Use a single composite action only in Docs and Preview. Fall back to the existing Cargo export for cache misses or invalid data. Retain the default fresh build.
- acceptance:
  - "Run `bun test tools/scripts/fixtures/jpeg-source.spec.ts` covering disabled, invalid, missing, and verified inputs."
  - "Run `bun run fixtures:images` in the unit and compare all outputs with the verified corpus. Run `bun run validate`."
- shipped-in: `ee30c0e63806`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/fixtures/jpeg-source.spec.ts` covering disabled, invalid, missing, and verified inputs.
- Run `bun run fixtures:images` in the unit and compare all outputs with the verified corpus. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":191899,"agent":"gpt-6.3-astra","at":"2026-12-30T02:04:30.751Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-e9664c41-all/verified-fixture-reuse","wallMs":879899}
