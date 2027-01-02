---
id: x-a3bfbbff
title: "Verify the npm CLI link in the Node 18 offline release gate"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T21:57:01.413Z
shipped-in:
  - "4e8694eca3c0"
---

# x-a3bfbbff — Verify the npm CLI link in the Node 18 offline release gate

## goal

Certify the single-package npm install under Node 18 when npm creates the SDK executable link.

## why

Release certification 49162470480 failed in the offline Node 18 smoke because npm creates node_modules/.bin for the SDK executable. Keep rejecting transitive packages and verify the link and installed command.

## non-goals

- Do not alter the published SDK, release authorization or the required CI surfaces.

## slices

- global_gate: none

### S1 — Verify the installed SDK executable and dependency-free layout
- **Status**: done
- **Files**: `tools/scripts/package/node18-smoke.script.mjs`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`node tools/scripts/package/node18-smoke.script.mjs` passes with the pinned renderer, validates the CLI link and keeps the transitive dependency check."
- ledger: {"activeMs":49918,"agent":"gpt-6-luna","at":"2026-12-13T21:59:58.918Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-a3bfbbff-S1/verify-node18-offline-cli","wallMs":49918}
- shipped-in: `4e8694eca3c0`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 4e8694eca3c0, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) exited0 under Node v18.20.8 (the pinned .github/.node-version, installed via fnm) with YAMPDF_CHROME set to the G25 engine: Node 18 offline npm pack/install: E… — S1 independently reviewed in G25: Node18 offline smoke passed with the pinned renderer and CLI/dependency assertions. Prerequisites built in-unit first: cargo worker binary and TS dist; Node18.20.8 provided by fnm matching .github/.node-version since the host default is24.16.0 and the toolbox ships Node22.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/x-a3bfbbff-S1/verify-node18-offline-cli on develop (refs/heads/wip/implement/gpt-6-luna/x-a3bfbbff-S1/verify-node18-offline-cli) (4e8694eca3c0d882efc5320382a04aac18b77372), opened by mai-code-2-flash

## acceptance

- `node tools/scripts/package/node18-smoke.script.mjs` passes with the pinned renderer, validates the CLI link and keeps the transitive dependency check.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T21:57:06.972Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-a3bfbbff-all/work"}
