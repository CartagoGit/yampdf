---
id: x-31798554
title: "Attach native image evidence to published Preview projections"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T21:26:25.488Z
---

# x-31798554 — Attach native image evidence to published Preview projections

## goal

Show image evidence for the exact published PDF that a Preview callback generated.

## why

Native rendering already produces image evidence for the Inspector. Final callback projections currently publish a PDF and page geometry without this evidence, so the Inspector cannot show verified decisions for output created through callbacks.

## non-goals

- Keep the draft route on the existing single PDF frame. Keep the existing worker wire contract and the container isolation boundary.

## slices

- global_gate: none

### S1 — Validate bounded projection evidence before staging or publishing
- **Status**: pending
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/projection.spec.ts`
- **Gate**: e2e
- **Decisions**: Only the trusted server route opts in for final and staged projections, after authorizing the callback render job. Decode the existing native PDF and metadata frames inside the existing output budget and deadline. Bind inspected image evidence to the exact staged or current publication ID. Reject a missing or invalid evidence frame before publication and preserve the previous PDF and revision.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts --bail` verifies draft, stage, direct publication and commit behavior, evidence identity and validation, fail-closed worker responses, and the callback boundary."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/projection.spec.ts @cb35d29
- ledger: {"activeMs":47791,"agent":"gpt-6.2-sol","at":"2026-12-11T21:32:55.791Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-31798554-S1/attach-image-evidence-to-published-projections","wallMs":47791}
- shipped-in: `af0e6ad2af33`

## acceptance

- `bun test apps/preview/tests/projection.spec.ts --bail` verifies draft, stage, direct publication and commit behavior, evidence identity and validation, fail-closed worker responses, and the callback boundary.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T21:26:29.403Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-31798554-all/scope-published-projection-image-evidence"}
