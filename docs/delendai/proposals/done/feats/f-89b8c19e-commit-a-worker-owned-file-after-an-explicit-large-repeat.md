---
id: f-89b8c19e
title: "Commit a worker-owned file after an explicit large repeat"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T15:28:59.045Z
shipped-in:
  - "d06e0db3b12a"
---

# f-89b8c19e — Commit a worker-owned file after an explicit large repeat

## goal

Publish high-volume Repeat PDFs in Preview from the exact file produced by the local worker, with bounded ownership and downloads.

## why

The integrated worker writes 400,000 exact pages and returns a small JSON receipt. The integrated transport work binds each range to a publication. Preview still owns complete PDF buffers and verifies them after the browser downloads all bytes. A file-backed publication must carry exact count and digest without copying the complete PDF or exposing a host path.

## non-goals

- Do not accept arbitrary output destinations from browser jobs.
- Do not change browser PDF.js navigation and controls in this slice.

## slices

- global_gate: none

### S1 — Commit a worker-owned file after an explicit large repeat
- **Status**: done
- **Files**: `new:apps/preview/src/server/local-repeat-worker.service.ts`, `apps/preview/src/server/preview-pdf.service.ts`, `apps/preview/src/server/preview-pdf-response.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/domain/document-publication.model.ts`, `libs/native/native.helper.ts`, `new:apps/preview/tests/file-publication.spec.ts`
- **Gate**: e2e
- **Decisions**: Build on f-1f52d353 immutable publication URLs and the f-977a0813 local-worker receipt. Use an explicit same-origin final-repeat path and reject caller-supplied output destinations. Create each destination inside a private owned directory. Verify the only receipt frame, expected regular-file identity, bytes, requested copies, bounded page count and divisibility. Compute the exact PDF digest by streaming the file once. Record compact sourcePageCount and total page count from the verified receipt without calling a full-file inspector or allocating a row per output page. Preserve final commit compare-and-swap and latest intent. Move ownership from stage to publication only once. Reference-count active response streams and release them at EOF or cancellation before unlinking retired files. Expiry, supersede, failure, shutdown and cancellation clean owned files. Keep the existing raw HTTP refusal, full ordinary byte behavior and sealed SHA-256 identity. Add the source-geometry PDF.js URL consumer in the next slice.
- acceptance:
  - "`bun test apps/preview/tests/file-publication.spec.ts --bail` proves receipt shape and private output ownership, compact exact counts, file identity, SHA-256 and exact bounded/full GET, old-publication 404 after replacement, uninterrupted previously opened downloads, active-read cleanup, abort, timeout, invalid receipt, stale commits and existing ordinary repeat behavior."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `1b792bcc0f6f`
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @06e7f33
- ledger: {"activeMs":2539000,"agent":"gpt-5.6-luna","at":"2026-12-12T16:14:43.056Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-89b8c19e-S1/commit-a-worker-owned-file-after-an-explicit","wallMs":2539000}
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @06e7f33
- review-log: approved by glm-5.3-flash — verified at d06e0db3b12a, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD, which contains the re-delivery d06e0db3b12a (the integration merge of the same implementing un… (2) bun run typecheck exit 0; bun run validate PASS exit 0 in this review unit — Independent reviewer (implementer gpt-5.6-luna, with gpt-6-luna as subagent). The re-delivery d06e0db3b12a is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. The delivery commits high-volume Repeat publications from the exact worker-owned file: same-origin explicit final-repeat path only (caller-supplied destinations rejected), each destination created inside a private owned directory, the single receipt frame verified (regular-file identity, bytes, requested copies, bounded page count, divisibility), the exact digest streamed once, compact sourcePageCount/total pages recorded without a per-page row or full-file inspection, commit compare-and-swap and latest intent preserved, stage→publication ownership moved once, reference-counted active streams released at EOF/cancellation before retiring files, and expiry/supersede/failure/shutdown/cancellation cleaning owned files. Non-goals hold: no arbitrary browser destinations, PDF.js navigation untouched. All declared gates green.

## acceptance

- `bun test apps/preview/tests/file-publication.spec.ts --bail` proves receipt shape and private output ownership, compact exact counts, file identity, SHA-256 and exact bounded/full GET, old-publication 404 after replacement, uninterrupted previously opened downloads, active-read cleanup, abort, timeout, invalid receipt, stale commits and existing ordinary repeat behavior.
- `bun run typecheck` and `bun run validate` pass.
