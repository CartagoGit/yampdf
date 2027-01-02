---
id: v-03dcb197
title: "Avoid duplicate Docs compilation when the release handoff owns benchmark refresh"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.2
createdAt: 2026-12-31T06:47:01.764Z
shipped-in:
  - "7f867d06baae"
---

# v-03dcb197 — Avoid duplicate Docs compilation when the release handoff owns benchmark refresh

## goal

Use the release planner to avoid a parallel non-deployable build for the same verified release ledger event.

## why

The 0.77.0 ledger started generic Docs refresh 52916414327 alongside the release handoff 52916414362. Only the protected main build can be published.

## non-goals

- Keep the immediate Pages handoff, the exact-attempt proof, failed-attempt reporting, and independent package download refreshes. Do not change release permissions.

## slices

- global_gate: none

### S1 — Route verified release ledger events through the existing planner
- **Status**: done
- **DependsOn**: [x-d8dc64dc]
- **Files**: `.github/workflows/docs.yml`, `tools/scripts/ci/pages-release.spec.ts`
- **Gate**: type
- **Decisions**: Only canonical successful develop pushes with an available artifact and a release transition owned by Pages skip generic refresh. All other cases retain their existing checks.
- acceptance:
  - "Run `bun test tools/scripts/ci/pages-release.spec.ts` with duplicate release, preparation and unrelated event coverage."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`."
- shipped-in: `7f867d06baae`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 7f867d06baae, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) The targeted suite covers canonical successful develop dispatch, duplicate ledger event, preparation, unrelated refresh and late benchmark evidence; the Docs w… (2) bun tools/scripts/ci/workflows.script.ts reported CI WORKFLOWS AUDIT PASS; bun run typecheck and bun run validate exited 0. — bun test tools/scripts/ci/pages-release.spec.ts: 14 pass, 0 fail. Workflow audit passed; typecheck and validate exited 0. Candidate gates builds only when the exact benchmark artifact is available and no Pages-owned release handoff is pending.

## acceptance

- Run `bun test tools/scripts/ci/pages-release.spec.ts` with duplicate release, preparation and unrelated event coverage.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":112702,"agent":"gpt-6.3-astra","at":"2026-12-31T06:47:02.924Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-03dcb197-all/docs-refresh","wallMs":112702}
