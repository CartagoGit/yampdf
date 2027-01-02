---
id: c-2c3287d3
title: "Record the verified public npm 0.18.4 consumer"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T15:18:11.171Z
shipped-in:
  - "4765962a7c4b"
---

# c-2c3287d3 — Record the verified public npm 0.18.4 consumer

## goal

Record the independently released npm package after verifying protected publication, an ordinary public install, and disconnected rendering.

## why

YamPdf v0.52.0 advances the independent npm SDK to 0.18.4. The ledger must preserve previous receipts until the protected publication and ordinary installed consumer are verified.

## non-goals

- No registry uploads, retagging, lifecycle changes or deployments from this ledger unit.

## slices

- global_gate: none

### S1 — Record exact npm package bytes and ordinary consumer proof
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-public-0.18.4.md`
- **Gate**: none
- **Decisions**: Reuse the protected npm registrar and the isolated public consumer. Keep the main promotion authority, preserve every other registry receipt, and report only verified public versions.
- acceptance:
  - "Run `bun tools/scripts/package/public-consumer-proof.script.ts npm 0.18.4 930c0c8aa6f037129e071fd9f27c6decbb91e5e1 --output=CHECKPOINT_JSON --live` after the protected publication."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.52.0 ts/v0.18.4 52322678962 1 --consumer-proof=CHECKPOINT_JSON` after validating the exact workflow attempt and published archive."
  - "Run `bun run validate` and check that all other registry receipts are preserved."
- shipped-in: `4765962a7c4b`
- ledger: {"activeMs":64177,"agent":"gpt-6.2-sol","at":"2026-12-28T15:44:41.177Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-2c3287d3-S1/record-the-verified-public-npm-0-18-4-consumer","wallMs":1454177}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 4765962a7c4b, no gate to run; acceptance 3/3: (1) Retained public-consumer JSON records the live unpinned npm install as passed at v0.18.4 from exact commit 930c0c8aa6f037129e071fd9f27c6decbb91e5e1, with cold … (2) Retained recorder log says the verified npm receipt was recorded; workflow/provenance and tarball equality evidence are present, and evidence document ties run… (3) bun run validate passes in review worktree; git diff --check passes; before/after receipt snapshots compare equal for all non-npm registries. — All three criteria independently supported by retained exact proof/run logs and ledger evidence; no live recording mutation performed.

## acceptance

- Run `bun tools/scripts/package/public-consumer-proof.script.ts npm 0.18.4 930c0c8aa6f037129e071fd9f27c6decbb91e5e1 --output=CHECKPOINT_JSON --live` after the protected publication.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.52.0 ts/v0.18.4 52322678962 1 --consumer-proof=CHECKPOINT_JSON` after validating the exact workflow attempt and published archive.
- Run `bun run validate` and check that all other registry receipts are preserved.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T15:18:17.373Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2c3287d3-all/record-npm-0184"}
