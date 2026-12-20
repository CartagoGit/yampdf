---
id: x-a9d7fd26
title: "Wait for Packagist mirror disappearance after verified version retirement"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T18:42:29.721Z
---

# x-a9d7fd26 — Wait for Packagist mirror disappearance after verified version retirement

## goal

After an accepted Packagist DELETE, confirm disappearance through bounded fresh Composer metadata polling before proceeding; fail closed on timeout or alias drift without exposing credentials.

## why

The Packagist CDN can mirror an accepted deletion for a bounded interval. A single immediate GET can falsely report that a version remains and stop a safe sequential cleanup, while proceeding without fresh absence confirmation would weaken the existing safety invariant.

## non-goals

- No registry writes beyond the existing explicitly confirmed DELETE
- No changes to composerVersions or verifyAlias identity rules
- No credentials in read requests, logs, errors, or test fixtures
- No unbounded retries or waiting for unrelated registries

## slices

- global_gate: none

### S1 — Bounded disappearance polling after DELETE
- **Status**: review
- **Files**: `tools/scripts/release/engine/retire-packagist-versions.script.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; after a 204 or 404 DELETE, repeatedly call fresh composerVersions GETs with a fixed maximum attempt count and bounded delay until the target is absent."
  - "Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; re-run verifyAlias on every observation and stop immediately with the existing redacted stopped result if the certified alias changes or metadata becomes invalid."
  - "Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; on timeout return stopped for that version and never attempt a later target."
- shipped-in: `8be7b0203ed2`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- ledger: {"activeMs":701000,"agent":"gpt-5.6-luna","at":"2026-12-20T19:07:27.163Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-a9d7fd26-S1/wait-for-packagist-mirror-disappearance-after","wallMs":1462000}

### S2 — Deterministic mirror-delay and fail-closed tests
- **Status**: review
- **Files**: `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "In `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, inject delayed absence and prove polling succeeds without a second DELETE."
  - "In `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, inject a timeout and prove no later version is attempted."
  - "In `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, inject certified-alias drift during polling and prove the operation stops without logging credentials."
  - "Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail` and `bun run validate`."
- shipped-in: `8be7b0203ed2`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; after a 204 or 404 DELETE, repeatedly call fresh composerVersions GETs with a fixed maximum attempt count and bounded delay until the target is absent.
- Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; re-run verifyAlias on every observation and stop immediately with the existing redacted stopped result if the certified alias changes or metadata becomes invalid.
- Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; on timeout return stopped for that version and never attempt a later target.
- In `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, inject delayed absence and prove polling succeeds without a second DELETE.
- In `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, inject a timeout and prove no later version is attempted.
- In `tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts`, inject certified-alias drift during polling and prove the operation stops without logging credentials.
- Run `bun test tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T18:42:36.716Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-a9d7fd26-all/work"}
