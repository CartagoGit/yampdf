---
id: x-367dae7c
title: "Bound inactive Cargo target retention immediately after each owned run"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:50:31.946Z
shipped-in:
  - "0bace23dd8bc"
---

# x-367dae7c — Bound inactive Cargo target retention immediately after each owned run

## goal

Ensure normal local checks and future shared native build/test commands remove obsolete idle input fingerprints automatically even during rapid same-day development, while preserving active/current and recent useful caches.

## why

User explicitly rejects accumulating caches that require periodic manual removal. Root measured 60 fingerprint directories and 31GiB in all-targets before cleanup, with multiple new roots created during one day. Current x-f5d1eadf applies 24-hour grace to every inactive target before considering it removable; this means an arbitrary number of rapid same-day changes can retain many gigabytes even though keepTargets=2. The normal post-check janitor already uses exact ownership, process proof and stable lock; reuse it and make retention truly bounded for ended builds.

## non-goals

- Never delete active processes, current protected target, foreign/unmarked/unsafe entries, explicit retained evidence, runtime worker/renderer cache or user data. No separate cache mechanism or manual timer. Preserve fixture crash grace and existing platform fallback.

## slices

- global_gate: none

### S1 — Apply bounded idle target retention independent of fixture grace
- **Status**: done
- **Files**: `tools/scripts/cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `tools/scripts/cache/repository-cache.script.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: e2e
- **Decisions**: Use one canonical retention policy: always retain the current target, most recent other reusable idle target and all verified active/locked targets; all remaining safe owned inactive Cargo fingerprints may be pruned immediately after normal build/check/test exits, without waiting24h. Fixture orphan grace remains separate because abandoned test evidence/process teardown can still need it. Preserve deterministic tie-breaks, shared root ownership/marker checks, stable lock and fresh process snapshot under lock, no unknown adoption. Report protected active/current vs idle eligible in inventory so unavoidable active bytes are honest. If active entries exceed the idle budget, preserve them and reconsider after ownership ends. Coordinate with r-869cd491 and x-f30d29c8 before editing shared service; preserve app fixture/child semantics. Avoid repeated heavy scans and do not claim a hard total byte cap when active data exists.
- acceptance:
  - "Run `bun test tools/scripts/cache/repository-cache.spec.ts tools/scripts/ci/rust-all-targets.spec.ts --bail`; fixture creates many clean owned targets younger than24h and verifies ordinary post-check sweep retains current/recent/active only, active lock and orphan process never deleted, expired/young generated fixtures still follow grace, unknown/foreign/symlink/unsafe protected."
  - "Run `bun run typecheck`, `bun run validate` and demonstrate actual normal owned Rust check with a synthetic inactive same-day noncurrent fingerprint removes it without explicit cache:prune; verify no real user data removed by fixture tests."
- ledger: {"activeMs":61502,"agent":"gpt-5.6-luna","at":"2026-12-20T14:21:57.502Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-367dae7c-S1/bound-inactive-cargo-target-retention","wallMs":1022502}
- shipped-in: `0bace23dd8bc`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 0bace23dd8bc, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 2/2: (1) The specified cache and rust-all-target tests passed (20/20), covering same-day target pruning, active and locked target protection, fixture grace, foreign and… (2) bun run typecheck and bun run validate exited 0; a normal owned rust-all-target check removed a synthetic inactive same-day noncurrent fingerprint without call… — One full normal check completed and a synthetic same-day target remained eligible; after removing that owned synthetic fixture, I repeated with a freshly recreated same-day noncurrent target. The normal bun tools/scripts/ci/rust-all-targets.script.ts exited 0 and removed that synthetic target automatically. The two existing current/recent targets remained intact. Specified tests: 20 pass; typecheck and validate exited 0.

## acceptance

- Run `bun test tools/scripts/cache/repository-cache.spec.ts tools/scripts/ci/rust-all-targets.spec.ts --bail`; fixture creates many clean owned targets younger than24h and verifies ordinary post-check sweep retains current/recent/active only, active lock and orphan process never deleted, expired/young generated fixtures still follow grace, unknown/foreign/symlink/unsafe protected.
- Run `bun run typecheck`, `bun run validate` and demonstrate actual normal owned Rust check with a synthetic inactive same-day noncurrent fingerprint removes it without explicit cache:prune; verify no real user data removed by fixture tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T13:50:50.676Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-367dae7c-all/work"}
