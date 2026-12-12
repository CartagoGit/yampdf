---
id: x-40645ec2
title: "Enforce independent proposal review in the configured workflow"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.19
createdAt: 2026-12-12T00:30:58.921Z
shipped-in:
  - "24863ff0fcc6"
---

# x-40645ec2 — Enforce independent proposal review in the configured workflow

## goal

Keep delivered slices eligible for independent review and prevent Delendai from marking reviewed work done without a peer verdict.

## why

The YamPdf bootstrap and owner require an independent review. The shipped x-120ef7ee in ce19cd36 nevertheless moved from review to done during work deliver and has no independent verdict. Installed Delendai 0.4.19 defaults requirePeerReview to false and the project did not explicitly set it.

## non-goals

- Do not invoke or configure metered accounts, change provider credentials, or substitute another review model.
- Do not manufacture review evidence or prevent implementation from landing on develop.

## slices

- global_gate: none

### S1 — Enable the existing Delendai peer-review requirement
- **Status**: done
- **Files**: `delendai.config.json`
- **Gate**: type
- **Decisions**: Enable the native proposals requirePeerReview flag. Keep the existing instance-independence rule and the owner-selected MAI review through Batuta. Verify delivered work can land while its review remains pending.
- acceptance:
  - "`delendai config get plugins.proposals.options.requirePeerReview` reports true and `bun run validate` passes."
  - "`delendai proposals review-queue` shows delivered evidence waiting for review, with no fabricated approval and no paid request."
- shipped-in: `24863ff0fcc6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 24863ff0fcc6, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Config returned true and bun run validate passed; diff is limited to delendai.config.json plus the proposal ledger. (2) JSON queue showed 156 slices needing verdicts, 0 blocked, 0 waiting on implementer, and real proposal/slice entries; no paid request or fabricated approval was… — Verified peer-review configuration and live review evidence. requirePeerReview is true, bun run validate passed, and review-queue reports real in_review/pending slices with no fabricated approvals.

## acceptance

- `delendai config get plugins.proposals.options.requirePeerReview` reports true and `bun run validate` passes.
- `delendai proposals review-queue` shows delivered evidence waiting for review, with no fabricated approval and no paid request.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T00:31:13.492Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-40645ec2-all/work"}
