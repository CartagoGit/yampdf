---
id: c-bca4887b
title: "Release v0.6.1 — versions decided by the Release Engine"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T04:19:50.572Z
last-transition-id: 711825fe-54e2-4bac-9c95-d3f00f16baed
last-correlation-id: 711825fe-54e2-4bac-9c95-d3f00f16baed
last-transition-from: in-progress
last-transition-at: 2026-12-04T04:22:00.668Z
---

# c-bca4887b — Release v0.6.1 — versions decided by the Release Engine

## goal

Release v0.6.1: the release that ships the Release Engine, the current libraries and the preview legibility fix — with every component version DECIDED MECHANICALLY by the engine (core 0.1.1, TypeScript 0.2.1, Python 0.2.1, PHP 0.1.1) instead of typed by hand, then the policy-mandated validated PR develop→main, tag on main only, develop rehydrated.

## why

The post-v0.6.0 work (Release Engine, lopdf 0.47 / tungstenite 0.30 / base64 0.23 / sha2 0.11, the native-worker parity gates, the per-job toolbox rule and the WCAG AA fix) is reviewed and landed but not yet released. This release also proves the new machinery end to end: the engine computed the plan (core patch, bindings adopting it, publish order dependencies-first), wrote the versions into the manifests and the ledger, and the release notes state the versions it decided.

## non-goals

- No registry publication (owner-gated, PROJECT-POLICY §2.6)
- No macOS/Windows claims
- No contract change (still v0)
- No behaviour change beyond what already landed and was reviewed

## slices

- global_gate: lint

### S1 — v0.6.1 bump + engine-written component versions + release PR
- **Status**: review
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`, `bindings/ts/package.json`, `bindings/python/pyproject.toml`, `bindings/php/composer.json`, `releases/state.json`, `package.json`, `CHANGELOG.md`, `README.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the Release Engine's prepare wrote the computed versions into the manifests and the ledger: core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1 — and `bun run release:plan` reports them as the published set"
  - "package.json version is 0.6.1, CHANGELOG.md has a [0.6.1] entry (dated 2026-12-04) that states the component versions were decided by the Release Engine, and README's status line says v0.6.1"
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0, and the version-honesty gate passes with the new ledger"
- shipped-in: `b4b2d39b171d`
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- the Release Engine's prepare wrote the computed versions into the manifests and the ledger: core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1 — and `bun run release:plan` reports them as the published set
- package.json version is 0.6.1, CHANGELOG.md has a [0.6.1] entry (dated 2026-12-04) that states the component versions were decided by the Release Engine, and README's status line says v0.6.1
- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0, and the version-honesty gate passes with the new ledger
