---
id: f-1f52d353
title: "Bind Preview PDF ranges to the exact publication"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T15:05:05.672Z
shipped-in:
  - "69d295802781"
---

# f-1f52d353 — Bind Preview PDF ranges to the exact publication

## goal

Serve stable byte ranges from an identified Preview publication as the transport for a file-backed reader and exact downloads.

## why

The file-backed worker in f-977a0813 can return a bounded receipt for a 400,000-page PDF. The Preview session currently owns complete byte buffers and its PDF route returns a fresh full copy. The client downloads the full body to verify its digest and PDF.js loads an ArrayBuffer. This prevents a faithful, responsive Preview of high-volume publications.

## non-goals

- Keep the ordinary byte-returning repeat and existing inline PDF behavior compatible.
- Do not expose disk paths or accept an arbitrary output destination from the browser.
- Do not derive the exact page count from a raster or scroll window.
- This infrastructure slice prepares the range endpoint. Worker-owned file storage and the browser URL source ship in follow-up slices after this exact transport is verified.

## slices

- global_gate: none

### S1 — Bind PDF range responses to an immutable publication
- **Status**: done
- **Files**: `new:apps/preview/src/server/preview-pdf-response.service.ts`, `apps/preview/src/server/preview.script.ts`, `new:apps/preview/tests/pdf-range.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the existing latest PDF endpoint and add a publication-bound URL parameter. For a known publication serve GET, HEAD and a single RFC 9110 bytes range over a typed Blob-compatible body. Keep one copy of all identity and download headers, a strong ETag deriving from the existing PDF digest, and exact length/page-count distinction. Ignore unsupported range units and multi-range requests, return 416 for an unsatisfiable single range, clamp the end, and honor strong If-Range. A requested publication ID that is no longer available returns 404 before selecting a body so range retries cannot join revisions. Filesystem ownership and reader loading remain separate. Use only a bounded view or slice for 206; no copying the full source just to answer a range.
- acceptance:
  - "`bun test apps/preview/tests/pdf-range.spec.ts --bail` verifies full PDF equivalence, HEAD, closed/open/suffix ranges, bounds, 416, If-Range, unsupported/multi-range fallback, exact range response headers, download disposition and stale publication rejection after replacement."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/pdf-range.spec.ts @62e2d0b
- ledger: {"activeMs":218998,"agent":"gpt-6.2-sol","at":"2026-12-12T15:17:47.998Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-1f52d353-S1/bind-preview-pdf-ranges-to-the-exact-publication","wallMs":218998}
- shipped-in: `3ac0877c7840`
- criterion-evidence: 1 fail apps/preview/tests/pdf-range.spec.ts @62e2d0b
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/pdf-range.spec.ts @62e2d0b
- criterion-evidence: 1 fail apps/preview/tests/pdf-range.spec.ts @62e2d0b
- review-log: approved by glm-5.3-flash — verified at 69d295802781, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD, which contains the re-delivery 69d295802781 (the integration merge of the same implementing un… (2) bun run typecheck exit 0; bun run validate PASS exit 0 in this review unit — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 69d295802781 is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. The range transport is bound to an immutable publication identity: a publication-bound URL parameter serves GET/HEAD and a single RFC 9110 bytes range over a typed Blob-compatible body, with 206 answered from a bounded view/slice (no full-source copy), strong ETag from the existing digest, and stale-ID 404 before body selection so range retries cannot join revisions (worker-owned storage and browser URL source correctly stay in follow-up slices per the non-goals). The existing latest PDF endpoint and inline behavior remain (non-goals hold).

## acceptance

- `bun test apps/preview/tests/pdf-range.spec.ts --bail` verifies full PDF equivalence, HEAD, closed/open/suffix ranges, bounds, 416, If-Range, unsupported/multi-range fallback, exact range response headers, download disposition and stale publication rejection after replacement.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T15:05:13.889Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-1f52d353-all/work"}
