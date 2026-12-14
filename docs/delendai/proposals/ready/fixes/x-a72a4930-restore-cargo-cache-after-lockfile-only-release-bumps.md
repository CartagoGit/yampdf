---
id: x-a72a4930
title: "restore Cargo cache after lockfile-only release bumps"
kind: fix
status: ready
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:13:04.259Z
---

# x-a72a4930 — restore Cargo cache after lockfile-only release bumps

## goal

Allow cargo-offline CI to reuse a compatible same-runner Cargo cache after a lockfile-only release version bump while retaining exact lockfile hashing as the primary key.

## why

A verified Windows job rebuilt the worker for over 21 minutes after only Cargo.lock release-version bytes changed, because the exact cache key missed and no safe fallback existed.

## non-goals

- No Rust dependency or lockfile changes
- No broad cross-OS cache reuse
- No gate or timeout weakening

## slices

- global_gate: none

### S1 — scoped cargo cache restore fallback
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` and the workflow audit accept a primary exact Cargo.lock cache key plus same-OS/architecture/stable-lifecycle restore keys, with cargo test --locked preserved."

## acceptance

- `bun run validate` and the workflow audit accept a primary exact Cargo.lock cache key plus same-OS/architecture/stable-lifecycle restore keys, with cargo test --locked preserved.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T22:13:11.121Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-a72a4930-all/cargo-offline-cache-fallback"}
