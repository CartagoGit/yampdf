---
id: c-4dc41792
title: "Record the YamPdf 0.50.0 release and verified registry receipts"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T09:38:02.739Z
shipped-in:
  - "f90a3bfc0339"
---

# c-4dc41792 — Record the YamPdf 0.50.0 release and verified registry receipts

## goal

Import the certified project promotion and record verified Python, Rust and Java publications under their independent component versions.

## why

The pre-alpha project release and prior independent package recovery each carry distinct source and public consumption evidence.

## non-goals

- Uploading archives, deploying Pages, editing historical release notes, or transitioning the lifecycle.

## slices

- global_gate: none

### S1 — Record the exact Git release and three public package receipts
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.50.0.md`
- **Gate**: none
- **Decisions**: Merge the exact main promotion into the owned unit. Preserve carried component tags and record the successful independent public workflows at their original promotion.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=6f24eb742f43d17da7ddd072c6aa242896aa7d22 --tag=v0.50.0` twice and compare the ledger bytes."
  - "Run `bun tools/scripts/release/engine/record-crates.script.ts --record`, `bun tools/scripts/release/engine/record-pypi.script.ts --record` and `bun tools/scripts/release/engine/record-maven.script.ts --record` with the exact admitted candidates and successful workflow receipts."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.50.0` on the resulting ledger."
- shipped-in: `f90a3bfc0339`
- ledger: {"activeMs":337828,"agent":"gpt-6.2-sol","at":"2026-12-28T09:42:22.828Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-4dc41792-S1/record-the-yampdf-0-50-0-release-and-verified","wallMs":337828}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at f90a3bfc0339, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 3/3: (1) Replayed exact record.script.ts twice in isolated detached d27fb0c8a historical worktree. Both ledger SHA-256 values ed51656f match retained git-release-ledger… (2) Retained record-crates, record-pypi and record-maven receipts each canonically hash-identical to their respective final f90a3bfc0339 ledger entries; original r… (3) bun run validate and typecheck passed in complete review unit; retained public-distribution-live-v0.50.0-with-bootstrap.json binds tag to main 6f24eb74 and pre… — Historical replay created no external writes, then temp worktree removed. Public v0.50.0 release and annotated tag verified.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/c-4dc41792-S1/record-the-yampdf-0-50-0-release-and-verified on develop (refs/heads/wip/implement/gpt-6.2-sol/c-4dc41792-S1/record-the-yampdf-0-50-0-release-and-verified) (f90a3bfc033961a521d2dc6c32666f85f1f89450), opened by gpt-6-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=6f24eb742f43d17da7ddd072c6aa242896aa7d22 --tag=v0.50.0` twice and compare the ledger bytes.
- Run `bun tools/scripts/release/engine/record-crates.script.ts --record`, `bun tools/scripts/release/engine/record-pypi.script.ts --record` and `bun tools/scripts/release/engine/record-maven.script.ts --record` with the exact admitted candidates and successful workflow receipts.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.50.0` on the resulting ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T09:38:09.001Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-4dc41792-all/work"}
