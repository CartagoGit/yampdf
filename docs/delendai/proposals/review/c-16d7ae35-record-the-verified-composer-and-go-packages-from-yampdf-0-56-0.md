---
id: c-16d7ae35
title: "Record the verified Composer and Go packages from YamPdf 0.56.0"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:44:53.357Z
---

# c-16d7ae35 — Record the verified Composer and Go packages from YamPdf 0.56.0

## goal

Expose public Composer 0.16.3 and Go 0.2.13 through the shared package catalog after verifying both installations from normal public registries.

## why

Packagist and the Go proxy published their certified aliases from promotion 103. Both ordinary installs resolved to df526d1c and produced real PDFs from a cold runtime and a disconnected warm runtime. The catalog must project these exact receipts from the canonical release ledger.

## non-goals

- Uploading any packages, altering Git tags, recording pending versions, deploying Pages, or changing the release lifecycle.

## slices

- global_gate: none

### S1 — Admit the two exact published consumer receipts
- **Status**: pending
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/public-composer-go-0.56.0.md`
- **Gate**: type
- **Decisions**: Use the canonical anonymous recorders after the Git release is recorded. Keep the two current receipts separate from other registries and retain all previously verified publication history.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.56.0 --consumer-proof=FILE --record` and verify normal Composer installation, exact tagged source and cold and disconnected warm output."
  - "Run `bun tools/scripts/release/engine/record-go.script.ts --version=0.2.13 --commit=df526d1c6727a533f7cf857d016b438c41f05f39 --promotion=103 --public-proof=FILE --record` and verify exact Go module origin, content sums and cold and disconnected warm PDF evidence."
  - "Run `bun run validate` and `git diff --check`. Confirm only the PHP and Go public versions advanced and that other registry receipts and Git release metadata are unchanged."
- shipped-in: `27013d479a91`
- ledger: {"activeMs":38298,"agent":"gpt-6.2-sol","at":"2026-12-28T23:49:53.298Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-16d7ae35-S1/record-the-verified-composer-and-go-packages","wallMs":38298}

## acceptance

- Run `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.56.0 --consumer-proof=FILE --record` and verify normal Composer installation, exact tagged source and cold and disconnected warm output.
- Run `bun tools/scripts/release/engine/record-go.script.ts --version=0.2.13 --commit=df526d1c6727a533f7cf857d016b438c41f05f39 --promotion=103 --public-proof=FILE --record` and verify exact Go module origin, content sums and cold and disconnected warm PDF evidence.
- Run `bun run validate` and `git diff --check`. Confirm only the PHP and Go public versions advanced and that other registry receipts and Git release metadata are unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:45:00.967Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-16d7ae35-all-G6/record-public-composer-go-0560"}
