---
id: x-daa1b7cc
title: "Bind lifecycle admission to the exact native distribution evidence"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T06:27:49.354Z
shipped-in:
  - "8ee36126f01d7e49269ecf404eb17eb1375ba8a3"
---

# x-daa1b7cc — Bind lifecycle admission to the exact native distribution evidence

## goal

Require native distribution evidence to cover every required candidate lane and match its recorded publication at alpha and production admission.

## why

The release-wide plan already checks exact ordinary registry versions and component commits. The compact lifecycle gate currently accepts a substituted native publication digest even when the ledger records an exact digest, and only compares candidate ordinary registries for newly added lanes. The full public matrix also requires C and C++ to share one archive.

## non-goals

- Changing supported platforms, publishing registries, promoting the lifecycle, changing proof for an existing SDK or discarding the supported freshly verified native proof path when no ledger publication exists.

## slices

- global_gate: none

### S1 — Match recorded native identity and require coverage for new native lanes
- **Status**: done
- **Files**: `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`
- **Gate**: type
- **Decisions**: Match a committed native digest when present. Preserve the existing fresh proof path when a native lane has no committed digest. C99 and C++11 share one release archive and must identify the same native publication evidence. Read required candidate native lanes from the existing support inventory and block an introduced lane until a preceding release has exact evidence. Preserve ordinary registry and documentation checks.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts`, `bun run typecheck` and `bun run validate`. Reject recorded native digest substitution, inconsistent C/C++ evidence and a native lane introduced at the transition. Preserve historical fresh native proof acceptance and exact matching receipt acceptance."
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.58.0` and `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate. Explain remaining authoritative blockers without publishing or forcing a package version."
- shipped-in: `b6cff3180127`
- ledger: {"activeMs":127064,"agent":"gpt-6.2-sol","at":"2026-12-29T06:32:48.064Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-daa1b7cc-S1/bind-lifecycle-admission-to-the-exact-native","wallMs":127064}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts,tools/scripts/package/public-distribution-matrix.spec.ts @8b09d94
- review-log: approved by gpt-6-luna — verified at 8ee36126f01d, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) At the delivered merge 8ee36126f01d7e49269ecf404eb17eb1375ba8a3, the focused test command exited 0 with 29 pass and 0 fail; typecheck exited 0; validate exited… (2) Both commands exited 0. The v0.58.0 matrix is incomplete: core 0.19.0, Python 0.18.0, PHP 0.17.0, .NET 0.2.13, Java 0.3.8, and Ruby 0.1.4 await verified public…

## acceptance

- Run `bun test tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts`, `bun run typecheck` and `bun run validate`. Reject recorded native digest substitution, inconsistent C/C++ evidence and a native lane introduced at the transition. Preserve historical fresh native proof acceptance and exact matching receipt acceptance.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.58.0` and `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate. Explain remaining authoritative blockers without publishing or forcing a package version.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T06:27:57.009Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-daa1b7cc-all/work"}
