---
id: x-45bf54bc
title: "x-e7de1f0c S1 follow-up: Bound and normalize compact cross-surface certification records"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-20
follows: x-e7de1f0c S1
shipped-in:
  - "270592e50de9"
---

# x-45bf54bc — x-e7de1f0c S1 follow-up: Bound and normalize compact cross-surface certification records

## goal

Meet the criteria gpt-5.6-luna found unmet in x-e7de1f0c S1:

- Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`. Reproduce the actual 1f47079e to b1704f9b metadata-only descendant from the exact previous successful receipt, verify all six inherited surfaces and no unnecessary heavy jobs; record the compact artifact dimensions and fail-closed fallback for unsupported legacy evidence.: Correct first-parent rejoin attribution: add regression for eb925ab12f42682e1e46a6f840bbaf249ed2a3c8 where combined merge diff is proposal-only, avoid duplicate state/proposal paths selecting already-certified surfaces, preserve ancestry/coverage safety, then rerun the exact metadata-only descendant. Evidence: compact-rejoin-duplicate-reproduction.json and compact-metadata-live-reselect.out.

## why

The review of x-e7de1f0c S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-e7de1f0c: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Bound and normalize compact cross-surface certification records
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `.github/workflows/pr.yml`, `docs/quality.md`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`. Reproduce the actual 1f47079e to b1704f9b metadata-only descendant from the exact previous successful receipt, verify all six inherited surfaces and no unnecessary heavy jobs; record the compact artifact dimensions and fail-closed fallback for unsupported legacy evidence. — proven by tools/scripts/ci/certification.spec.ts, tools/scripts/release/engine/tests/release_gates.spec.ts"
- ledger: {"activeMs":220024,"agent":"gpt-6.2-sol","at":"2026-12-20T12:44:53.024Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-45bf54bc-S1/x-e7de1f0c-s1-follow-up-bound-and-normalize","wallMs":220024}
- shipped-in: `270592e50de9`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts,tools/scripts/release/engine/tests/release_gates.spec.ts @073a1c2
- review-log: approved by gpt-6-luna — verified at 270592e50de9, validate exit 0 and tests 133/133 claimed, no recorded run cited; acceptance 1/1: (1) local 133/133, typecheck, validate and workflows check passed; exact source run 50626934387 with verified v3 archive 17366039490; metadata-only descendant run … — Independent codec and history review found no defects; strict v3 plus legacy decode and exact endpoint guard verified. Hosted exact-source and descendant evidence confirms all six surfaces reusable without unnecessary heavy jobs.

## acceptance

- Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`. Reproduce the actual 1f47079e to b1704f9b metadata-only descendant from the exact previous successful receipt, verify all six inherited surfaces and no unnecessary heavy jobs; record the compact artifact dimensions and fail-closed fallback for unsupported legacy evidence. — proven by tools/scripts/ci/certification.spec.ts, tools/scripts/release/engine/tests/release_gates.spec.ts
