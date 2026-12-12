---
id: f-61e58d62
title: "Reduce the Preview startup payload and defer optional editor modules"
kind: feat
status: ready
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T07:48:55.231Z
---

# f-61e58d62 — Reduce the Preview startup payload and defer optional editor modules

## goal

Transfer and evaluate less JavaScript before the Preview workspace opens, while keeping the existing offline editor and PDF viewer behavior.

## why

On frozen develop dabe858142be, three clean headless sessions at 1440 and 390 pixels each transferred 5,511,233 bytes over 22 requests before the first canvas was observed. The uncompressed app.js alone was 3,971,182 bytes and PDF.js worker was about 1.27 MB. The measured first-canvas upper bounds ranged from 6.37 to 9.14 seconds under concurrent local work; transfer size is reproducible and is measured separately from browser and native rendering latency. The Bun graph identifies Prettier and its plugins and the LESS compiler as heavy synchronous inputs even when no formatting or LESS editing is used. A local build with the same browser target and minification produced a 2,848,067-byte entrypoint; gzip reduced it to 1,375,420 bytes.

## non-goals

- Keep browser rendering and native PDF semantics, source access, and development reload behavior.
- Keep offline packaging and one shared formatter, stylesheet compiler, and PDF.js implementation.
- Do not turn variable wall-clock timing into a cross-platform CI assertion.

## slices

- global_gate: none

### S1 — Build compact browser assets and load optional editor modules on demand
- **Status**: pending
- **Files**: `apps/preview/src/client/format.ui.ts`, `apps/preview/src/client/style-compiler.ui.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the current client asset build and HTTP response path. Minify the browser entry and styles, keep identity bytes for clients without usable compression, and use precomputed compressed representations where smaller. Negotiate explicit and weighted encodings consistently; use correct Vary, content encoding, and representation-specific validators for GET, HEAD and 304 responses. Keep local pinned modules and load the optional formatter and LESS implementation only along their actual call paths. Use generated asset metadata for bundle dependencies, safe same-origin asset resolution and hot reload. Preserve editor formatting, localized action states, copy behavior, and final exports.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` proves identity, zero-weight compression, a compressed body equal to the identity after decoding, HEAD parity, variant-specific validators, and conditional responses. With the current feature set app.js identity is below 3.2 MB and its compressed representation is below 1.6 MB."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` verifies the formatter and LESS payloads are absent from the initial entrypoint, remain accessible through approved same-origin routes, and reduce initial transferred bytes for a pristine workspace."
  - "`bun test apps/preview/tests/design.spec.ts --bail --timeout 60000` drills native draft, final publication, syntax editing and stylesheet hot reload at the existing viewport sizes. `bun test apps/preview/tests/editor.spec.ts --bail` and `bun test apps/preview/tests/design.spec.ts --bail --timeout 60000` confirm first-use formatting, LESS preview, hot reload after editing an imported dependency, and consistent final rendering."
  - "`bun run typecheck` and `bun run validate` pass. Keep resource and first-canvas observations with the delivery receipt; report native latency independently of transfer size."

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --bail` proves identity, zero-weight compression, a compressed body equal to the identity after decoding, HEAD parity, variant-specific validators, and conditional responses. With the current feature set app.js identity is below 3.2 MB and its compressed representation is below 1.6 MB.
- `bun test apps/preview/tests/preview.spec.ts --bail` verifies the formatter and LESS payloads are absent from the initial entrypoint, remain accessible through approved same-origin routes, and reduce initial transferred bytes for a pristine workspace.
- `bun test apps/preview/tests/design.spec.ts --bail --timeout 60000` drills native draft, final publication, syntax editing and stylesheet hot reload at the existing viewport sizes. `bun test apps/preview/tests/editor.spec.ts --bail` and `bun test apps/preview/tests/design.spec.ts --bail --timeout 60000` confirm first-use formatting, LESS preview, hot reload after editing an imported dependency, and consistent final rendering.
- `bun run typecheck` and `bun run validate` pass. Keep resource and first-canvas observations with the delivery receipt; report native latency independently of transfer size.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T07:49:00.927Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-61e58d62-all/work"}
