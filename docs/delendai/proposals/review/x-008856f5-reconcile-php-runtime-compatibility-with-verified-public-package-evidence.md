---
id: x-008856f5
title: "Reconcile PHP runtime compatibility with verified public package evidence"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T01:33:20.424Z
---

# x-008856f5 — Reconcile PHP runtime compatibility with verified public package evidence

## goal

Expose and validate the actual PHP 7.4 minimum and empirically measured hosted PHP runtime combinations using Composer metadata, original receipt contents and immutable release-engine fingerprints.

## why

Public Packagist PHP0.14.0 declares >=7.4; hosted run 50678180255 at 8ae71a541fb43892a10a89647fc1d9548d722bfb passed 14 runtime lanes. The support matrix incorrectly states >=8.0. All lane receipts were downloaded and SHA-256 verified; the canonical package fingerprint is identical to the exact public PHP0.14.0 release and its historical qualification. The existing x-475e70ac proposal implemented PHP 7.4 and the runtime matrix; this follow-up fixes only the documentation projection/evidence gate. Older PHP runtime feasibility remains covered by x-1ef5e544.

## non-goals

- No per-SDK-version packages or forks, unsupported runtime claims, weakened integrity/TLS/process isolation, reliance on insecure shell argument handling, or changes to public versions by hand.

## slices

- global_gate: none

### S1 — Reconcile empirical PHP 7.4 through current version evidence with canonical metadata
- **Status**: review
- **Files**: `docs/planning/support-matrix.json`, `docs/quality.md`, `tools/scripts/validate/validate.script.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Read package floor directly from composer metadata, attach exact hosted source/runtime proof run 50678180255 and actual public receipt; make drift fail validation. Distinguish runtime, installer, OS, SDK and support claims. Retain legacy floor with security-safe operational constraints. PHP 7.4 introduced argv-array proc_open, which the SDK relies on for shell-independent process invocation; evaluate older support only with an equally safe implementation, no string-shell downgrade. Source: https://www.php.net/manual/en/function.proc-open.php . Reuse the canonical public-consumer receipt, recording OS/CPU, installer and runtime for each exact tested lane including compiler/build-tool requirements independently of consumer runtime. Link exact artifact and run SHA; do not infer other platforms. Bind every original lane receipt JSON and digest to exact source, runtime and platform. Match historical public proof and immutable qualification fingerprint, independently recompute available local Git history, no remote fetch for shallow checkouts. Preserve exact warmIsolation value and distinguish offline policy/cache reuse from host network isolation. Other SDK floors remain in the original separate follow-up draft.
- acceptance:
  - "Run `bun run validate` and `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts` plus `bun run typecheck`; reject changed minimum, duplicate lanes, source revision, package fingerprint, receipt payload and historical package mismatch."
  - "Verify exact hosted matrix and artifact evidence using `gh run view 50678180255` and `gh run download 50678180255`; confirm published PHP0.14.0 version/commit and canonical PHP alias package fingerprint without registry writes."
- shipped-in: `835ddb569ca1`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate` and `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts` plus `bun run typecheck`; reject changed minimum, duplicate lanes, source revision, package fingerprint, receipt payload and historical package mismatch.
- Verify exact hosted matrix and artifact evidence using `gh run view 50678180255` and `gh run download 50678180255`; confirm published PHP0.14.0 version/commit and canonical PHP alias package fingerprint without registry writes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":69000,"agent":"gpt-6.2-sol","at":"2026-12-21T01:33:25.678Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-008856f5-all/php-runtime-support-evidence","wallMs":69000}
