---
id: v-5dfe6e4f
title: "Retain exact runtime CI proof for project-only release metadata"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T01:52:46.972Z
shipped-in:
  - "f3ba958e90dd091b2c77c2b92b92ce783e8e65f6"
---

# v-5dfe6e4f — Retain exact runtime CI proof for project-only release metadata

## goal

Recognize a mechanically generated project-only release preparation as irrelevant to runtime suites when exact retained evidence already covers every unchanged input.

## why

Candidate commit 612f0c7d changes only the private root version and the generated project changelog. Replaying cumulative certification with complete retained evidence at 9e4109d11 still selects Core, bindings, Preview, Docs and MCP. The existing receipt replay accepts release recording and a narrow Docs application patch, but cannot recognize this project-only minor.

## non-goals

- Changing the required suites for a real product, dependency, packaging or workflow input change; changing publisher gating; exempting Docs or MCP without their own independent proof.

## slices

- global_gate: none

### S1 — Prove generated project metadata against its exact certified ancestor
- **Status**: done
- **DependsOn**: [x-c8a6dd68]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/prepare.script.ts`
- **Gate**: type
- **Decisions**: Extend the existing exact metadata proof only for the runtime consumers it already handles. Require one precise monotonic generated preparation across the retained-to-candidate history, a private root manifest equal apart from its mechanically determined version, and a changelog equal to the deterministic generated section. Validate immutable history and fail closed on unrelated paths, other manifest fields, changes in any package/app version or ledger, malformed notes, rollbacks or absence of exact successful source evidence.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with positive 0.57.0 project-only preparation and negative alterations, missing evidence, unrelated commits and rollback coverage. Assert Docs and MCP retain their ordinary selection."
  - "Run `bun run validate` and `bun run typecheck`. Replay the exact preparation against certified retained evidence and compare the hosted release path without removing coverage."
- shipped-in: `1a1a9cd61bb8`
- ledger: {"activeMs":444380,"agent":"gpt-6.2-sol","at":"2026-12-29T02:34:48.380Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-5dfe6e4f-S1/retain-exact-runtime-ci-proof-for-project-only","wallMs":444380}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @95cfde9
- review-log: approved by gpt-6-luna — verified at f3ba958e90dd, validate exit 0 and tests 94/94 claimed, no recorded run cited; acceptance 2/2: (1) bun test tools/scripts/ci/certification.spec.ts passed 94/94; exact project-only path selects Docs and MCP, missing retained proof selects all, and negative no… (2) bun run validate and bun run typecheck passed; exact replay d5b0d6ed against certified retained run 52427085829 preserves Docs and MCP while inheriting binding… — Independent approval on exact delivery merge f3ba958e90dd091b2c77c2b92b92ce783e8e65f6. The checkpoint summary says 101 tests; my direct exact-source certification.spec.ts run reported 94/94.

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with positive 0.57.0 project-only preparation and negative alterations, missing evidence, unrelated commits and rollback coverage. Assert Docs and MCP retain their ordinary selection.
- Run `bun run validate` and `bun run typecheck`. Replay the exact preparation against certified retained evidence and compare the hosted release path without removing coverage.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T01:52:52.899Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-5dfe6e4f-all/retain-ci-for-project-only-release-metadata"}
