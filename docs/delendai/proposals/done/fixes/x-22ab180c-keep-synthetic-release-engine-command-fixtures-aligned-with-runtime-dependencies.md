---
id: x-22ab180c
title: "Keep synthetic release engine command fixtures aligned with runtime dependencies"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T20:02:03.994Z
shipped-in:
  - "7a93048a919a3e44c3692d55ac56fd95ee543a00"
---

# x-22ab180c — Keep synthetic release engine command fixtures aligned with runtime dependencies

## goal

Restore the hosted Release Engine gate by sharing the dependency copy setup for isolated CLI fixtures.

## why

Exact develop720a1cb82 hosted run50671928087 gate job156358876954 reported 249/252 passing, three CLI record fixtures failed to resolve ../../cache/release-candidate-cache.service.ts after automatic compaction integration. Several tests duplicate the same partial file list; they need the actual release CLI runtime dependency closure.

## non-goals

- No changes to production recording, publication evidence, package versions, registry writes or test assertions about release behavior.
- Do not suppress module errors or bypass the actual release CLI in fixtures.

## slices

- global_gate: none

### S1 — Reuse exact release CLI fixture dependencies across tests
- **Status**: done
- **Files**: `tools/scripts/release/engine/tests/fixture.helper.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: type
- **Decisions**: Share the existing engine/native dependency copy routine, including the two cache services imported by ordinary recording. Preserve fixture-specific dependencies and real subprocess execution. Cover all duplicate release CLI copy sites using the same function so dependency additions do not drift.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/` and prove previously failing release-notes and baseline record fixtures pass without weakening assertions."
  - "Run `bun run typecheck` and `bun run validate`, then require the exact hosted PR gate after landing."
- shipped-in: `125549aa6960`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 7a93048a919a, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) PASS: 418 tests passed, 0 failed across 33 files. (2) PASS: typecheck and validate both exited 0.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/` and prove previously failing release-notes and baseline record fixtures pass without weakening assertions.
- Run `bun run typecheck` and `bun run validate`, then require the exact hosted PR gate after landing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":251810,"agent":"gpt-6.2-sol","at":"2026-12-20T20:02:10.913Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-22ab180c-all-G22/release-engine-fixture-dependency-closure","wallMs":251810}
