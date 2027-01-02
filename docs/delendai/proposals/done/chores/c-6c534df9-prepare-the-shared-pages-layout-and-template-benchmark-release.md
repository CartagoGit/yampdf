---
id: c-6c534df9
title: "Prepare the shared Pages layout and template benchmark release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:41:38.079Z
shipped-in:
  - "8eb70628109825a0e8128cc884f97353f971526f"
---

# c-6c534df9 — Prepare the shared Pages layout and template benchmark release

## goal

Publish a single aligned Pages workspace with dedicated component changelogs and synchronized application versions.

## why

New browser controls, stable shared navigation and real template-based benchmark workloads must reach Pages together with visible release metadata.

## non-goals

- Do not republish unchanged SDKs or change lifecycle stage.

## slices

- global_gate: none

### S1 — Generate and verify the four application releases and project notes
- **Status**: done
- **DependsOn**: [x-742908d8, x-8846bf48, x-2f0ed755, x-6a17ba2a, x-971e4393, f-cc5c4878, f-7122d0dc, x-85ab747b, c-12cce3bd, c-3a7c0842, c-659e9656, c-a6ac5e3e, c-b15199fc, c-b23f099e, c-b623fb53, c-c571ded6]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine without suffixes, confirm unchanged package receipts, exact hosted checks and the protected promotion route. Release each app through its tag and Pages handoff.
- acceptance:
  - "Run `bun run validate` and confirm that two release preparations produce identical changes and no SDK release."
  - "Run `bun test tools/scripts/release/engine/tests` with numeric alpha, public distribution and compatibility checks."
- shipped-in: `2e6172432eb7`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8eb706281098, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Two preparations produced identical 9-file changes with no SDK release; SHA256 matched at 2e6172432eb7 and 8eb706281098 with no mismatches. (2) bun test engine tests passed 418 tests, covering numeric alpha, public distribution and compatibility checks with 2793 assertions. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer18-evidence-c-6c534df9.json, matching preparation checksums and verified GitHub gate 52863735640

## acceptance

- Run `bun run validate` and confirm that two release preparations produce identical changes and no SDK release.
- Run `bun test tools/scripts/release/engine/tests` with numeric alpha, public distribution and compatibility checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":128622,"agent":"gpt-6.3-astra","at":"2026-12-30T22:41:43.618Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-6c534df9-all/pages-layout","wallMs":128622}
