---
id: x-feebaeec
title: "Keep a single pre-alpha release pinned through alpha qualification"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T07:23:20.274Z
shipped-in:
  - "eab3e4387c3c230a5a964d3d1389aeb45ac0196b"
---

# x-feebaeec — Keep a single pre-alpha release pinned through alpha qualification

## goal

Let develop advance while the release engine protects one immutable pre-alpha release from being superseded during distribution qualification.

## why

Each ordinary pre-alpha release changes lastRelease and makes the alpha gate require a new release-wide matrix, even while existing registry checks are pending. The owner asked to stop resetting this work. v0.58.0 is the visible certified main baseline with independently proved npm and Go lanes.

## non-goals

- Loosening public-consumer, documentation, package digest, certification or publication checks.
- Publishing any package or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Enforce the v0.58.0 alpha qualification pin in normal release planning
- **Status**: done
- **Files**: `releases/state.json`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts` to verify that an active pin blocks a superseding ordinary pre-alpha plan before manifest writes, confirms the exact tag and SHA, and preserves forward alpha planning and normal plans without a pin."
  - "Run `bun run validate` and the real release plan on the pinned checkout. Show the pinned project tag and version without changing the product lifecycle or preventing develop integration. Document how independently unchanged qualified package evidence retains its exact identity."
- shipped-in: `eab3e4387c3c`
- ledger: {"activeMs":230936,"agent":"gpt-6.2-sol","at":"2026-12-29T07:33:04.936Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-feebaeec-S1/keep-a-single-pre-alpha-release-pinned-through","wallMs":230936}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @568bcae
- review-log: approved by gpt-6-luna — verified at eab3e4387c3c, validate exit 0 and tests 31/31 claimed, no recorded run cited; acceptance 2/2: (1) Independent exact suite: 31 pass, 0 fail, 242 expect calls; pin blocks ordinary candidate, permits no-op and explicit alpha, and invalid tag/commit fail closed. (2) typecheck and validate passed; plan retains v0.58.0 / pre-alpha with the exact pin blocker. Unchanged component identities remain unchanged; docs bind reusable… — Independent review at exact delivery eab3e4387c3c230a5a964d3d1389aeb45ac0196b in named gpt-6-luna review checkout. Focused suite 31/31 (242 expectations), typecheck and validate passed. Real plan confirms pin behavior. No release or publication.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts` to verify that an active pin blocks a superseding ordinary pre-alpha plan before manifest writes, confirms the exact tag and SHA, and preserves forward alpha planning and normal plans without a pin.
- Run `bun run validate` and the real release plan on the pinned checkout. Show the pinned project tag and version without changing the product lifecycle or preventing develop integration. Document how independently unchanged qualified package evidence retains its exact identity.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T07:23:32.832Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-feebaeec-all/work"}
