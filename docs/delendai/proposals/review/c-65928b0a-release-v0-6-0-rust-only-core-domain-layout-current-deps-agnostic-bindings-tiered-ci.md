---
id: c-65928b0a
title: "Release v0.6.0 — Rust-only core, domain layout, current deps, agnostic bindings, tiered CI"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T22:57:39.612Z
last-transition-id: 87865a3a-4279-484f-b029-6b8af7ca93f5
last-correlation-id: 87865a3a-4279-484f-b029-6b8af7ca93f5
last-transition-from: in-progress
last-transition-at: 2026-12-03T23:01:31.748Z
---

# c-65928b0a — Release v0.6.0 — Rust-only core, domain layout, current deps, agnostic bindings, tiered CI

## goal

Release v0.6.0: the Rust-only core with architectural domain layout, current libraries, version-agnostic bindings, owner shortcuts and tiered CI. Version bump + CHANGELOG + README status, then the policy-mandated validated PR develop→main, tag on main only, develop rehydrated.

## why

All roadmap work through S12 is landed and independently reviewed (r-6d636c78, r-365e9405, f-21c4e253, r-0e6be7ee, f-f2f64ae5, i-a1597d31 done). PROJECT-POLICY §2: releases via validated PR develop→main, tag on main only, then rehydrate develop. v0.5.0 predates the TS-core retirement; v0.6.0 is the first release of the Rust-only architecture.

## non-goals

- No registry publication (owner-gated)
- No macOS/Windows claims
- No contract changes (v0)

## slices

- global_gate: none

### S1 — v0.6.0 bump + CHANGELOG + README status + release PR open
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `README.md`
- **Gate**: type
- **Decisions**: Delivered: package.json 0.6.0, CHANGELOG v0.6.0 entry (six reviewed proposals), README status + shortcuts. Release PR opened via release.script.ts open 0.6.0 after publish. Gates validate 0 tsc 0.
- acceptance:
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with package.json version 0.6.0; CHANGELOG.md has a v0.6.0 entry summarizing the Rust-only core, domain layout, deps, agnostic bindings, shortcuts and tiered CI; README status line says v0.6.0; `bun tools/scripts/release/release.script.ts open 0.6.0` opens the develop→main PR"
- review-state: in_review
- review-implementer: qwen-4-max
- shipped-in: `fae4e55f58a6`

## acceptance

- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with package.json version 0.6.0; CHANGELOG.md has a v0.6.0 entry summarizing the Rust-only core, domain layout, deps, agnostic bindings, shortcuts and tiered CI; README status line says v0.6.0; `bun tools/scripts/release/release.script.ts open 0.6.0` opens the develop→main PR
