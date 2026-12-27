---
id: c-036dcb06
title: "Record the publicly installed YamPdf PHP 0.16.1 package"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T23:56:06.721Z
---

# c-036dcb06 — Record the publicly installed YamPdf PHP 0.16.1 package

## goal

Record the verified independently versioned PHP package from ordinary public Composer installation and render evidence.

## why

Packagist serves 0.16.1 from the exact certified tag and both explicit and default installations passed in isolated consumers. The release-wide matrix and product metadata need the verified receipt.

## non-goals

- No registry mutation, visibility changes or deployment.
- No change to the PHP or project version.

## slices

- global_gate: none

### S1 — Record the exact public Composer receipt and rerun available gates
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/php-public-0.16.1.md`
- **Gate**: none
- **Decisions**: Reuse the Packagist recorder with the ordinary default consumer proof, record the source and artifact identity, and preserve the preceding PHP publication in history and other registry receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.46.0 --consumer-proof=FILE --record` with the exact installed proof and verify PHP 0.16.1 publication metadata."
  - "Run `bun run validate` and check that all other publication receipts retain their prior bytes and the previous PHP publication remains in history."
- shipped-in: `76b8e7bb532d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.46.0 --consumer-proof=FILE --record` with the exact installed proof and verify PHP 0.16.1 publication metadata.
- Run `bun run validate` and check that all other publication receipts retain their prior bytes and the previous PHP publication remains in history.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":113535,"agent":"gpt-6.2-sol","at":"2026-12-27T23:56:12.100Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-036dcb06-all/record-php-0-16-1-public-proof","wallMs":113535}
