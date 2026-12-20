---
id: x-12abc7f3
title: "Reuse the matching native offline Cargo cache after lockfile-only version changes"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:38:36.944Z
---

# x-12abc7f3 — Reuse the matching native offline Cargo cache after lockfile-only version changes

## goal

Keep the Linux ARM64, macOS ARM64 and Windows x64 offline-platform gate efficient across release-version-only Cargo.lock changes while retaining exact dependency resolution.

## why

Retired x-a72a4930 at 8fbb46930e7971b577459fee7e87a44f714e5a9e identified a long rebuild after a lockfile-only release bump. On develop df41288d90d1f6883ab6bd083149841037f719db, .github/workflows/pr.yml:248-253 still defines the exact Cargo.lock cache key without a scoped restore prefix. The following worker contract command is also missing --locked while the managed engine lifecycle command has it. No current open proposal covers this cache fallback; the current platform certification matrix and receipt rules must remain intact.

## non-goals

- Do not change Cargo dependencies or Cargo.lock, broaden cache reuse across OS, architecture or toolchain channel, change job selection or lower the existing certification gates.
- Do not dispatch extra hosted runs or consume credits solely to create a cache.

## slices

- global_gate: none

### S1 — Reuse the matching native offline Cargo cache after lockfile-only version changes
- **Status**: review
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Keep an exact Cargo.lock hash as the primary key and put a stable-channel namespace before that hash, with a restore prefix that fixes runner.os, runner.arch and stable channel. Do not use a prefix that can cross toolchain channels or runner architectures. Add --locked to the existing release-mode PDF-only worker contract command, preserving the exact test, matrix, no-renderer restrictions and lifecycle gate. Update the existing workflow audit to require the exact primary and restore key shape, both locked commands and unchanged matrix; a one-time cold cache caused by the new stable namespace is acceptable.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts --bail` and `bun run validate`. The audit must require exact lockfile hashing plus a same-OS/architecture/stable-channel restore prefix, both locked native test commands, and all three existing matrix legs."
  - "At the next normal authorized hosted certification, `gh run view <run-id> --log` must retain the exact matrix results and cache primary/fallback observation if available; do not claim a hit or elapsed-time improvement before it is measured."
- ledger: {"activeMs":150811,"agent":"gpt-6.2-sol","at":"2026-12-20T06:43:52.811Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-12abc7f3-S1/reuse-the-matching-native-offline-cargo-cache","wallMs":150811}
- shipped-in: `9daedf24b411`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts --bail` and `bun run validate`. The audit must require exact lockfile hashing plus a same-OS/architecture/stable-channel restore prefix, both locked native test commands, and all three existing matrix legs.
- At the next normal authorized hosted certification, `gh run view <run-id> --log` must retain the exact matrix results and cache primary/fallback observation if available; do not claim a hit or elapsed-time improvement before it is measured.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:38:43.912Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-12abc7f3-all/work"}
