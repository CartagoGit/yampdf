---
id: c-a0a2c0d6
title: "Record the partial public qualification of YamPdf 0.50.0"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T09:56:04.238Z
---

# c-a0a2c0d6 — Record the partial public qualification of YamPdf 0.50.0

## goal

Record release-pinned public installation evidence for every verified 0.50.0 lane and make the RubyGems enrollment blocker explicit.

## why

The public distribution evidence used by the alpha entrance policy ends at 0.45.0 and predates Java publication and the latest certified native SDK. The legacy 0.50.0 report considered only enrolled lanes.

## non-goals

- Changing package versions, publishing a package or approving lifecycle advancement.

## slices

- global_gate: none

### S1 — Record the exact public consumer scope and outstanding Ruby lane
- **Status**: pending
- **Files**: `docs/delendai/evidence/public-distribution-matrix.md`
- **Gate**: type
- **Decisions**: Keep historical evidence intact and record current results with exact release and ledger SHAs, public identities, per-lane proof digests, and the missing Ruby bootstrap.
- acceptance:
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.50.0 --live --output=ABSOLUTE_CHECKPOINT_JSON` with the exact Python and Java candidates. Preserve the resulting incomplete report and its SHA-256."
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and `bun run validate`."
- shipped-in: `140e543e8bef`
- criterion-evidence: 2 pass tools/scripts/package/public-distribution-matrix.spec.ts,libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @f436f9a
- ledger: {"activeMs":652000,"agent":"gpt-6.2-sol","at":"2026-12-28T10:08:47.705Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-a0a2c0d6-S1/record-the-partial-public-qualification-of","wallMs":652000}

## acceptance

- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.50.0 --live --output=ABSOLUTE_CHECKPOINT_JSON` with the exact Python and Java candidates. Preserve the resulting incomplete report and its SHA-256.
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T09:56:12.089Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-a0a2c0d6-all/work"}
