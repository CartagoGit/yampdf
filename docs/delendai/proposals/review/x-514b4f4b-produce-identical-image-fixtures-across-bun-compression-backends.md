---
id: x-514b4f4b
title: "Produce identical image fixtures across Bun compression backends"
kind: fix
status: review
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T23:04:44.041Z
---

# x-514b4f4b — Produce identical image fixtures across Bun compression backends

## goal

Use a pinned compressor to make PNG and PDF fixture bytes reproducible across Bun releases.

## why

Review of v-e9664c41 found that Bun 1.4.2 passes fixtures:images while Bun 1.5.0 changes all five Flate-bearing outputs for identical inputs and JPEG digest.

## non-goals

- Do not weaken the hash manifest, change the input pixels, or change SDK compression.

## slices

- global_gate: none

### S1 — Pin the fixture DEFLATE implementation and verify the full corpus
- **Status**: review
- **DependsOn**: [v-e9664c41]
- **Files**: `tools/scripts/fixtures/image-corpus.script.ts`, `fixtures/image-corpus/manifest.json`, `package.json`, `bun.lock`, `apps/preview/package.json`
- **Gate**: type
- **Decisions**: Reuse the existing pinned fflate version as a direct tooling dependency. Compare decoded streams and raster data before changing the canonical digests. Preserve the verified JPEG and independent PDF checks.
- acceptance:
  - "Run `bun run fixtures:images` on Bun 1.4 and 1.5 with byte-identical results. Verify unchanged decoded payloads and validate all three PDFs with `qpdf --check`."
  - "Run `bun test tools/scripts/fixtures/jpeg-source.spec.ts`, `bun run validate` and `git diff --check`."
- shipped-in: `4ad64a850c99`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run fixtures:images` on Bun 1.4 and 1.5 with byte-identical results. Verify unchanged decoded payloads and validate all three PDFs with `qpdf --check`.
- Run `bun test tools/scripts/fixtures/jpeg-source.spec.ts`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":186572,"agent":"gpt-6.3-astra","at":"2027-01-01T23:04:49.240Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-514b4f4b-all/fixture-deflate","wallMs":866572}
