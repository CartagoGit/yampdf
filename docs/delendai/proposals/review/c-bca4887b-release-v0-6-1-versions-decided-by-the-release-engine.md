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
last-transition-id: f2a07cbd-af46-4e87-9cf5-47883bab8098
last-correlation-id: f2a07cbd-af46-4e87-9cf5-47883bab8098
last-transition-from: in-progress
last-transition-at: 2026-12-04T04:38:33.214Z
shipped-in:
  - "0608fc0860779c73342be38b18ea854bae81c0c7"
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
- **Status**: done
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`, `bindings/ts/package.json`, `bindings/python/pyproject.toml`, `bindings/php/composer.json`, `releases/state.json`, `package.json`, `CHANGELOG.md`, `README.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the Release Engine's prepare wrote the computed versions into the manifests and the ledger: core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1 — and `bun run release:plan` reports them as the published set"
  - "package.json version is 0.6.1, CHANGELOG.md has a [0.6.1] entry (dated 2026-12-04) that states the component versions were decided by the Release Engine, and README's status line says v0.6.1"
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0, and the version-honesty gate passes with the new ledger"
- shipped-in: `b4b2d39b171d`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: requested_changes by claude-opus-4.8 — DEFECT (release lockfile out of sync, in S1 declared Files): core/Cargo.toml bumped to 0.1.1 but core/Cargo.lock still pins [[package]] name=yampdf version=0.1.0. cargo check --locked exits 101 ('cannot update the lock file ... because --locked was passed'); cargo update -p yampdf --offline moves the lock yampdf 0.1.0 -> 0.1.1 (one-line change). FIX: run 'cargo update -p yampdf --offline' (or cargo build --release) in core/ and commit the Cargo.lock change on the release branch so the release tree is self-consistent (a plain cargo build currently silently rewrites the lock, dirtying the tree; core/Cargo.lock is listed in S1 Files but was never written by prepare, which only touches the manifest+ledger). Everything else verified PASS: bun install --frozen-lockfile / bun run validate / bunx tsc --noEmit all exit 0; version-honesty gate green; engine computed core 0.1.0->0.1.1, ts 0.2.0->0.2.1, python 0.2.0->0.2.1, php 0.1.0->0.1.1 (reasons+order core->ts->python->php, reproduced at 8623c4a^); release:plan deterministic (identical twice); manifests+ledger carry 0.1.1/0.2.1/0.2.1/0.1.1; package.json 0.6.1; CHANGELOG [0.6.1] 2026-12-04 engine-decided; README v0.6.1; honesty OK (no registry/macOS/Windows/1.0 claims); PR #18 OPEN develop->main green; finish guard requires MERGED + origin/main==mergeCommit + tag-on-main-only; diff stat clean.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: v0.6.1 landed (commit 8623c4a, merge b4b2d39) and the reviewer's lockfile defect is fixed (commit 8c05843, merge 0608fc0): core/Cargo.lock now pins yampdf 0.1.1 and 'cargo check --locked' exits 0. The engine wrote the versions (core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1, publish order core -> ts -> python -> php); package.json is 0.6.1, CHANGELOG has the [0.6.1] entry dated 2026-12-04 naming the engine-decided versions, README says v0.6.1. Release PR #18 is open. Gates: validate 0, tsc 0, cargo check --locked 0, engine suite 25/25.
- review-log: approved by claude-sonnet-4.6 — verified at 0608fc086077, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 3/3: (1) verified: core/Cargo.toml=0.1.1, bindings/ts/package.json=0.2.1, bindings/python/pyproject.toml=0.2.1, bindings/php/composer.json=0.1.1, releases/state.json ha… (2) package.json version=0.6.1; CHANGELOG [0.6.1] - 2026-12-04 reads 'DECIDED BY THE RELEASE ENGINE, not by hand: core 0.1.1, TypeScript 0.2.1, Python 0.2.1, PHP 0… (3) bun run validate exit 0 (31 checks pass, including 'release engine registry, policy and ledger agree'); bunx tsc --noEmit exit 0; bun install --frozen-lockfile…

### S2 — Release Engine regenerates the Rust lockfile when it writes a version
- **Status**: done
- **Files**: `tools/scripts/release/engine/prepare.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "when prepare writes a version for a Rust component, it regenerates that crate's Cargo.lock (cargo update -p <crate> --offline, falling back to cargo generate-lockfile) so the lockfile pins the new crate version"
  - "the delivered release leaves `cargo check --locked` exiting 0 in core/ and the working tree clean (no silent lock rewrite)"
  - "`bun run validate` and `bunx tsc --noEmit` exit 0 and the engine suite still passes"
- shipped-in: `0608fc086077`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at 0608fc086077, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 3/3: (1) tools/scripts/release/engine/prepare.script.ts contains syncRustLockfile() that runs 'cargo update -p <name> --offline' (falling back to 'cargo generate-lockfi… (2) cd core && cargo check --locked --offline: exit 0, checking yampdf v0.1.1; git status --short: empty (working tree clean) (3) bun run validate exit 0 (31 checks pass); bunx tsc --noEmit exit 0; engine suite 25 pass 0 fail (tools/scripts/release/engine/tests/engine.spec.ts, 25/25)

## acceptance

- the Release Engine's prepare wrote the computed versions into the manifests and the ledger: core 0.1.1, ts 0.2.1, python 0.2.1, php 0.1.1 — and `bun run release:plan` reports them as the published set
- package.json version is 0.6.1, CHANGELOG.md has a [0.6.1] entry (dated 2026-12-04) that states the component versions were decided by the Release Engine, and README's status line says v0.6.1
- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0, and the version-honesty gate passes with the new ledger
- when prepare writes a version for a Rust component, it regenerates that crate's Cargo.lock (cargo update -p <crate> --offline, falling back to cargo generate-lockfile) so the lockfile pins the new crate version
- the delivered release leaves `cargo check --locked` exiting 0 in core/ and the working tree clean (no silent lock rewrite)
- `bun run validate` and `bunx tsc --noEmit` exit 0 and the engine suite still passes
