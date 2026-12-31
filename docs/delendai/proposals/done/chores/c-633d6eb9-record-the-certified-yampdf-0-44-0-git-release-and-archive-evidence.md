---
id: c-633d6eb9
title: "Record the certified YamPdf 0.44.0 Git release and archive evidence"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T18:52:16.208Z
shipped-in:
  - "dc14db714a0f"
---

# c-633d6eb9 — Record the certified YamPdf 0.44.0 Git release and archive evidence

## goal

Rehydrate develop with the exact main promotion and reconcile the independent release ledger and evidence.

## why

Release v0.44.0 and its component tags were created from validated PR 87; publication receipts are a separate proof.

## non-goals

- No public registry writes or production deployment from this ledger unit.
- No public receipt until the ordinary consumer and registry evidence are verified.

## slices

- global_gate: none

### S1 — Reconcile the certified main tag into the release ledger and distribution evidence
- **Status**: done
- **Files**: `releases/state.json`, `docs/delendai/evidence/public-distribution-matrix.md`
- **Gate**: type
- **Decisions**: Merge the exact validated main commit into this owned worktree and use the Release Engine record command. Persist deferred registry aliases from the annotated origin tag, preserve public receipts, and record the evidence for the 0.44.0 Git release and private native archive separately.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=0bbbb9a783b7b5e2f691d6c95b1934a3fc7be035 --tag=v0.44.0` and confirm exact released component versions, deferred aliases and unchanged registry publication evidence."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.44.0` to confirm unavailable exact releases are kept pending while npm publishing is in progress."
- shipped-in: `dc14db714a0f`
- ledger: {"activeMs":407684,"agent":"gpt-6.2-sol","at":"2026-12-27T18:56:18.684Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-633d6eb9-S1/record-0-44-0-git-release","wallMs":407684}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at dc14db714a0f, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Replayed exact v0.44.0 record.script.ts in isolated detached 758492a27 historical checkout; ledger SHA d49a8530 matches delivered dc14db714a0f bytes. Tagged ma… (2) bun run validate passed in historical checkout and current review unit; delivered public-distribution-matrix.md records exact v0.44.0 release and pending publi… — Current live matrix command reports latest-release restriction for historical v0.44.0, so delivered historical matrix evidence was used. No public install was inferred.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=0bbbb9a783b7b5e2f691d6c95b1934a3fc7be035 --tag=v0.44.0` and confirm exact released component versions, deferred aliases and unchanged registry publication evidence.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.44.0` to confirm unavailable exact releases are kept pending while npm publishing is in progress.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T18:52:22.494Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-633d6eb9-all/work"}
