---
id: x-e9f3a435
title: "Keep PHP compatibility tests valid during worker adoption"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:55:44.837Z
shipped-in:
  - "4255928977da7d89800af6f6e6524cb6fc9b3c3a"
---

# x-e9f3a435 — Keep PHP compatibility tests valid during worker adoption

## goal

Check working and released PHP worker identities against their own sources so a valid new adoption can certify independently before version preparation.

## why

GitHub run 52484513142 failed only at compatibility.spec.ts line 73: the test equates working adoption to the recorded release whenever the PHP manifest version has not yet been bumped. In the adopted source both version fields are still 0.17.0, but the newer certified worker correctly changed from core 0.17.4 to 0.19.0. Validate and the bindings suite passed. Adoption and version preparation are intentionally separate steps.

## non-goals

- No changes to package versions, production code, worker identity, validation requirements or any publication.

## slices

- global_gate: none

### S1 — Verify live compatibility and historical adoption separately
- **Status**: done
- **Files**: `tools/scripts/release/engine/tests/compatibility.spec.ts`
- **Gate**: type
- **Decisions**: Keep the exact check of the released ledger value against its release commit and the working projection against the exact admitted worker. Remove the assumption that an unchanged draft manifest version implies an unchanged worker. Reproduce the intermediate state in a disposable fixture or equivalent isolated replay.
- acceptance:
  - "Reproduce failure against exact adoption merge 39d9f0d88 and run `bun test tools/scripts/release/engine/tests/compatibility.spec.ts` with the corrected assertions for both adoption-only and prepared states."
  - "Run `bun test tools/scripts/release/engine/tests/` and `bun run validate`; retain independent checks for exact historical and effective working worker pin."
- shipped-in: `8db8f2800f92`
- ledger: {"activeMs":124339,"agent":"gpt-6.2-sol","at":"2026-12-29T08:59:29.339Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e9f3a435-S1/keep-php-compatibility-tests-valid-during-worker","wallMs":124339}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/compatibility.spec.ts @008e6e4
- review-log: approved by gpt-6-luna — verified at 4255928977da, validate exit 0 and tests 360/360 claimed, no recorded run cited; acceptance 2/2: (1) Retained `/tmp/yampdf-alpha-compatibility-replay.log` reproduces the stale assertion on exact adoption merge 39d9f0d88: recorded PHP worker 0.17.4 versus admit… (2) On exact delivered merge 4255928977da7d89800af6f6e6524cb6fc9b3c3a, `bun test tools/scripts/release/engine/tests/` passed 360/360 across 31 files (2,346 expecta… — Independent S1 review against exact delivering merge 4255928977da7d89800af6f6e6524cb6fc9b3c3a. The stale test assumption was reproduced on exact adoption merge 39d9f0d88 and corrected assertions pass in adoption-only replay and prepared state. Focused compatibility passed 11/11, full Release Engine suite 360/360 and validate passed. Historical released and effective working worker pins are checked independently as 0.17.4 and 0.19.0. Test-only change; no publication.

## acceptance

- Reproduce failure against exact adoption merge 39d9f0d88 and run `bun test tools/scripts/release/engine/tests/compatibility.spec.ts` with the corrected assertions for both adoption-only and prepared states.
- Run `bun test tools/scripts/release/engine/tests/` and `bun run validate`; retain independent checks for exact historical and effective working worker pin.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:55:52.926Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e9f3a435-all/work"}
