---
id: c-b15199fc
title: "Prepare the shared Preview studio and professional document gallery release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T14:35:18.417Z
shipped-in:
  - "feb46bdc882e67cf2a798d4192af1de0fe41e2c1"
---

# c-b15199fc — Prepare the shared Preview studio and professional document gallery release

## goal

Ship the numeric alpha minor computed for the studio and portable templates while preserving all SDK receipts.

## why

The published site needs the same editor shell, template gallery, zoom controls and local PDF reader as the CLI studio.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **DependsOn**: [c-3a7c0842, c-637d23b9, c-659e9656, c-a3488dcf, c-a6ac5e3e, c-b23f099e, f-0b044d36, f-9ec4effc, f-fc33d192, x-1885165a, x-48f6691f, x-5865eb97, x-830e2606, x-8aaf05a2, x-aab4fb9d, x-d7a659ae]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `47d5d98ec4d5`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at feb46bdc882e, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Bun validate passed; second 0.68.0 preparation had no changes and retained digest 64af063b639d5e1b17c1eb3638bc5152f53bb95cb6dd9c038fb2370eb87ba586. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer19-evidence-c-b15199fc.json, matching preparation checksums and verified GitHub gate 52783751947

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":592567,"agent":"gpt-6.3-astra","at":"2026-12-30T14:35:28.631Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-b15199fc-all/release-gallery","wallMs":3175567}
