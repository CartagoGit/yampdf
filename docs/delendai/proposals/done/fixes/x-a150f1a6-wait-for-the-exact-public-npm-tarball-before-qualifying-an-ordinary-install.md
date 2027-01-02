---
id: x-a150f1a6
title: "Wait for the exact public npm tarball before qualifying an ordinary install"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T04:03:19.692Z
shipped-in:
  - "c6962a2b884e709d16e9c1c48389ea5fb0619e6a"
---

# x-a150f1a6 — Wait for the exact public npm tarball before qualifying an ordinary install

## goal

Make the read-only public npm consumer resilient to a bounded negative-cache window without relaxing package or render verification.

## why

For the certified npm 0.18.2 release, trusted publishing, current dist-tags, provenance and GitHub asset attachment succeeded. The normal public tarball URL still returned cached HTTP 404 with max-age 300, while an uncached read returned the exact certified archive. The ordinary Docker npm install failed with E404 during this window.

## non-goals

- No new publishing operation, registry mirror, package version rewrite or substitute archive in the qualified install. No lifecycle promotion from metadata alone.

## slices

- global_gate: none

### S1 — Handle bounded public npm package propagation from the ordinary consumer
- **Status**: done
- **Files**: `tools/scripts/package/public-consumer-proof.script.ts`, `tools/scripts/package/public-consumer-proof.spec.ts`
- **Gate**: type
- **Decisions**: Keep the exact public version, channel, tarball URL and integrity admission, and the same ordinary npm install. Treat an exact tarball 404 after verified metadata as transient within one bounded readiness window. Stay in the same toolbox and network for readiness and installation. Surface a safe stage or HTTP class on failure; fail immediately for invalid identity, unsafe URLs or authorization errors. Preserve scratch teardown and all cold and disconnected warm proof checks.
- acceptance:
  - "Run `bun test tools/scripts/package/public-consumer-proof.spec.ts` with metadata present and tarball 404 then 200, persistent 404, nonretryable status, wrong identity and cleanup."
  - "Run `bun run validate` and replay the ordinary public 0.18.2 install with cold and disconnected warm renders while retaining the exact published digest."
- shipped-in: `ea46411d7c1c`
- ledger: {"activeMs":260967,"agent":"gpt-6.2-sol","at":"2026-12-28T04:17:43.967Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a150f1a6-S1/bounded-npm-ordinary-install","wallMs":260967}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/public-consumer-proof.spec.ts @ea46411
- review-log: approved by gpt-6-luna — verified at c6962a2b884e, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) The focused suite passed 7/7. It covers exact metadata admission before probing, same canonical tarball URL with 404 then 200, bounded persistent 404, immediat… (2) Delivery certification passed `bun run validate`. The ordinary public Docker consumer proof records 0.18.2 at commit 6de7d4b621d21d0b76ffae4ad30ce08a73a2f88c, … — Independent Luna review: bounded readiness retries only a transient 404 for the exact admitted npm tarball. Statuses, identity mismatches and ordinary install integrity remain fail-closed; prealpha qualification and cold/warm render requirements are preserved.

## acceptance

- Run `bun test tools/scripts/package/public-consumer-proof.spec.ts` with metadata present and tarball 404 then 200, persistent 404, nonretryable status, wrong identity and cleanup.
- Run `bun run validate` and replay the ordinary public 0.18.2 install with cold and disconnected warm renders while retaining the exact published digest.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T04:03:27.194Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a150f1a6-all/bounded-public-npm-propagation-proof"}
