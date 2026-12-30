---
id: x-080baefa
title: "Keep generated application changelogs out of functional suite selection"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:06:09.870Z
---

# x-080baefa — Keep generated application changelogs out of functional suite selection

## goal

Retain verified Preview and Docs coverage when only their generated application release notes change.

## why

Release note refreshes rerun both browser suites despite leaving application inputs unchanged.

## non-goals

- No workflow gating, retained evidence, or artifact format changes.
- No exclusions for source files, fixtures, nested Markdown, or manifests.

## slices

- global_gate: none

### S1 — Exclude only the four generated application changelog paths
- **Status**: review
- **DependsOn**: [v-b5e675b2, x-6193847d]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Derive exact paths from the Release Engine registry. Apply them only to the Preview and Docs functional jobs and keep the always-on release gate.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with exact notes paths, shipped inputs, and retained evidence cases."
- shipped-in: `265e3630dba0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with exact notes paths, shipped inputs, and retained evidence cases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":621480,"agent":"gpt-6.2-sol","at":"2026-12-30T18:06:15.979Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-080baefa-all/app-changelog-ci","wallMs":621480}
