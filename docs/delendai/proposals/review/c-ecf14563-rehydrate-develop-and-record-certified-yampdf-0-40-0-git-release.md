---
id: c-ecf14563
title: "Rehydrate develop and record certified YamPdf 0.40.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:36:31.718Z
---

# c-ecf14563 — Rehydrate develop and record certified YamPdf 0.40.0 Git release

## goal

Reconcile the validated main merge and record exact released Git identities with the Release Engine while preserving independent publication evidence.

## why

PR78 promoted exact certified fa130e9e9 to main 11ef774806aeb8d6237411a28cd6af9ef5404c22, preserving pre-alpha and independently released SDK versions. The guarded release finish publishes v0.40.0 and dispatches first PyPI and crates.io publication for their historical independent 0.15.0 components. Reconcile main ancestry and mechanically recorded Git release before subsequent registry receipts or SDK changes.

## non-goals

- No manual version edits, tag rewrites, stage change, new registry write, or production deployment.
- Preserve all previous publication receipts, history, qualifications and registry observations. Record public registry proof in separate certified units.

## slices

- global_gate: none

### S1 — Reconcile exact certified main and record tagged release
- **Status**: review
- **DependsOn**: [c-744a45cb, c-11d06467, c-ddfebfde]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Fetch exact annotated tags and origin/main. Merge the certified main release into this isolated official work unit only, then use record.script.ts --revision=11ef774806aeb8d6237411a28cd6af9ef5404c22 --tag=v0.40.0. Preserve publication receipts/history and qualifications byte-for-byte, require exact project/component version identities, repeat record idempotently and validate before certified delivery.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=11ef774806aeb8d6237411a28cd6af9ef5404c22 --tag=v0.40.0` and verify main ancestry and exact Git tags/recorded component identity; rerun record and verify no diff."
  - "Run `git diff -- releases/state.json` and assert prior registry receipt/history and qualification objects remain byte-equivalent, then `bun run validate` and relevant release engine tests."
- ledger: {"activeMs":532710,"agent":"gpt-6.2-sol","at":"2026-12-20T22:42:25.710Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-ecf14563-S1/rehydrate-develop-and-record-certified-yampdf-0","wallMs":532710}
- shipped-in: `2df4bad45a7d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=11ef774806aeb8d6237411a28cd6af9ef5404c22 --tag=v0.40.0` and verify main ancestry and exact Git tags/recorded component identity; rerun record and verify no diff.
- Run `git diff -- releases/state.json` and assert prior registry receipt/history and qualification objects remain byte-equivalent, then `bun run validate` and relevant release engine tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T22:36:37.803Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-ecf14563-all/work"}
