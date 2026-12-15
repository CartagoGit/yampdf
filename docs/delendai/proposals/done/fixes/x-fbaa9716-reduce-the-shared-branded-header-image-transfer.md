---
id: x-fbaa9716
title: "Reduce the shared branded header image transfer"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T07:00:11.331Z
shipped-in:
  - "e69918c5d62f"
---

# x-fbaa9716 — Reduce the shared branded header image transfer

## goal

Serve an appropriately sized derivative of the approved YamPdf logo to the shared 52 CSS pixel header on the Preview, dashboard, Docs, Benchmarks, and Downloads surfaces.

## why

Every application currently downloads a 1,183,427-byte original for the shared 52 CSS pixel header logo. In a pinned Chrome loopback prototype the responsive variants retained the same geometry and made one request, with measured transfer of 5,966 / 18,694 / 36,776 bytes at 1× / 2× / 3×. Real cold Preview startup measured 2,767,918 total resource bytes before the change. The original, banner and favicon must remain the canonical approved artwork.

## non-goals

- Restyle, redraw, replace or mutate the approved source art, banner or favicon.
- Add a renderer, external service, postinstall script or host image-conversion executable requirement for users of the Preview.
- Claim latency gains from file sizes alone.

## slices

- global_gate: none

### S1 — Use one generated responsive logo contract in both web delivery paths
- **Status**: done
- **Files**: `libs/app-shell/brand-assets.constant.ts`, `new:libs/app-shell/brand-variants.service.ts`, `libs/app-shell/app-header.component.tsx`, `libs/app-shell/package.json`, `libs/app-shell/preview-chrome.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/preview/src/server/preview.script.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/performance.spec.ts`, `bun.lock`
- **Gate**: none
- **Decisions**: Generate transparent PNG derivatives at 52, 104 and 156 pixels from the canonical logo. Use the smaller measured pure-JavaScript dependency graph in the app-shell workspace. Reuse prepared variants by source digest within the same process, prepare them at build/server setup, and route only the declared paths. Keep the approved original as the compatibility src and omit responsive candidates when local Preview preparation is unavailable.
- acceptance:
  - "`bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/site-shell.spec.ts --bail` proves deterministic derivative bytes, byte-for-byte copies of the three canonical assets, 52 CSS pixel shell geometry, DPR-specific local logo requests within 64 KiB, and preserved translated keyboard-operable artwork disclosure in the EN/ES route families."
  - "`bun test apps/preview/tests/preview.spec.ts apps/preview/tests/performance.spec.ts --bail` proves the same derivative paths and bytes on loopback Preview, preserves the original and legacy favicon paths, and records the cold browser resource bytes. The original image remains the fallback if generation is unavailable, derivative preparation is outside the hot request path, and the same automated proof measures local cold startup to expose any regression. `bun run typecheck` and `delendai validate` pass."
- shipped-in: `e69918c5d62f`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at e69918c5d62f, validate exit 0 and tests 72/75 claimed, no recorded run cited; acceptance 2/2: (1) Verified exact merge 5e5fe6ec75393ad68d56d196f3a79da595ba1291 and its first-parent delta; independently inspected deterministic 52/104/156 variants, canonical … (2) Independently inspected Preview setup/fallback: responsive variants are prepared outside request handling, caught preparation failure returns an empty list and… — Proof-only independent review of S1. Exact merge ancestry confirmed as merge commit 5e5fe6ec75393ad68d56d196f3a79da595ba1291 with parents d8f133b1a80e5e74e11d22563ec5499a0fad3266 and 8eeb97299409de7f7c7515da678286dc7eacda2d. Inspected first-parent delta and canonical hashes. No product source edits, publication, finish, or shared-branch work performed.

## acceptance

- `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/site-shell.spec.ts --bail` proves deterministic derivative bytes, byte-for-byte copies of the three canonical assets, 52 CSS pixel shell geometry, DPR-specific local logo requests within 64 KiB, and preserved translated keyboard-operable artwork disclosure in the EN/ES route families.
- `bun test apps/preview/tests/preview.spec.ts apps/preview/tests/performance.spec.ts --bail` proves the same derivative paths and bytes on loopback Preview, preserves the original and legacy favicon paths, and records the cold browser resource bytes. The original image remains the fallback if generation is unavailable, derivative preparation is outside the hot request path, and the same automated proof measures local cold startup to expose any regression. `bun run typecheck` and `delendai validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T07:00:27.939Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-fbaa9716-all-G2/work"}
