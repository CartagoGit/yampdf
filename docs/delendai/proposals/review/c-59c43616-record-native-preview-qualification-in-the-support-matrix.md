---
id: c-59c43616
title: "Record native Preview qualification in the support matrix"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T09:50:50.018Z
---

# c-59c43616 — Record native Preview qualification in the support matrix

## goal

Expose the hosted evidence for the HTML/CSS Preview and the newly verified Windows native npm consumer through the canonical support matrix.

## why

Native consumer run 48959134214 on 9d6625dc passed all five exact jobs. Each job proves English and Spanish at desktop and mobile widths, matching PDF publication and visible canvas, successful browser close and scoped startup cleanup. The canonical matrix currently describes earlier SDK and worker receipts and lacks an explicit Preview surface.

## non-goals

- This slice records the exact HTML/CSS Preview and Windows npm evidence and links the existing engine guide to it.

## slices

- global_gate: none

### S1 — Record five native Preview records and the Windows SDK receipt
- **Status**: review
- **Files**: `docs/planning/support-matrix.json`, `docs/engine-management.md`
- **Gate**: lint
- **Decisions**: Use direct exact-job links and the tested development SHA in the matrix. Give the engine guide one link to the canonical evidence and describe the workflow platform set.
- acceptance:
  - "`gh run view 48959134214 --json headSha,status,conclusion,jobs` shows five green jobs at exact 9d6625dc and successful Preview steps."
  - "`bun run validate` passes and the matrix contains five distinct native Preview records and one Windows native SDK record with their exact job links."
- ledger: {"activeMs":46160,"agent":"gpt-6.2-sol","at":"2026-12-12T09:53:30.160Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-59c43616-S1/record-native-preview-qualification-in-the","wallMs":46160}
- shipped-in: `3d53a6d853d0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `gh run view 48959134214 --json headSha,status,conclusion,jobs` shows five green jobs at exact 9d6625dc and successful Preview steps.
- `bun run validate` passes and the matrix contains five distinct native Preview records and one Windows native SDK record with their exact job links.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T09:50:55.392Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-59c43616-all/work"}
