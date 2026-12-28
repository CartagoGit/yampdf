---
id: x-a150f1a6
title: "Wait for the exact public npm tarball before qualifying an ordinary install"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T04:03:19.692Z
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
- **Status**: review
- **Files**: `tools/scripts/package/public-consumer-proof.script.ts`, `tools/scripts/package/public-consumer-proof.spec.ts`
- **Gate**: type
- **Decisions**: Keep the exact public version, channel, tarball URL and integrity admission, and the same ordinary npm install. Treat an exact tarball 404 after verified metadata as transient within one bounded readiness window. Stay in the same toolbox and network for readiness and installation. Surface a safe stage or HTTP class on failure; fail immediately for invalid identity, unsafe URLs or authorization errors. Preserve scratch teardown and all cold and disconnected warm proof checks.
- acceptance:
  - "Run `bun test tools/scripts/package/public-consumer-proof.spec.ts` with metadata present and tarball 404 then 200, persistent 404, nonretryable status, wrong identity and cleanup."
  - "Run `bun run validate` and replay the ordinary public 0.18.2 install with cold and disconnected warm renders while retaining the exact published digest."
- shipped-in: `ea46411d7c1c`
- ledger: {"activeMs":260967,"agent":"gpt-6.2-sol","at":"2026-12-28T04:17:43.967Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a150f1a6-S1/bounded-npm-ordinary-install","wallMs":260967}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/public-consumer-proof.spec.ts @ea46411

## acceptance

- Run `bun test tools/scripts/package/public-consumer-proof.spec.ts` with metadata present and tarball 404 then 200, persistent 404, nonretryable status, wrong identity and cleanup.
- Run `bun run validate` and replay the ordinary public 0.18.2 install with cold and disconnected warm renders while retaining the exact published digest.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T04:03:27.194Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a150f1a6-all/bounded-public-npm-propagation-proof"}
