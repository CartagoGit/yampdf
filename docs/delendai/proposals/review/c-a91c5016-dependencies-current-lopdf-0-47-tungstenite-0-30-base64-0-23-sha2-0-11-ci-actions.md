---
id: c-a91c5016
title: "Dependencies current — lopdf 0.47, tungstenite 0.30, base64 0.23, sha2 0.11 + CI actions"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T02:44:43.230Z
last-transition-id: 373bbac3-9e3f-4e4b-b6fc-5e429ee7a781
last-correlation-id: 373bbac3-9e3f-4e4b-b6fc-5e429ee7a781
last-transition-from: in-progress
last-transition-at: 2026-12-04T03:07:42.634Z
shipped-in:
  - "9232e676dde5271fc3e32ad3713095c8a194182e"
---

# c-a91c5016 — Dependencies current — lopdf 0.47, tungstenite 0.30, base64 0.23, sha2 0.11 + CI actions

## goal

Bring every tracked dependency to its current release, adapting the one place the new APIs require it, and prove the product still behaves identically: lopdf 0.42→0.47, tungstenite 0.24→0.30, base64 0.22→0.23, sha2 0.10→0.11 in the Rust core, plus actions/checkout 4→7 and actions/cache 4→6 in the CI workflows. The owner requires current libraries and a repository that is agnostic of language and language version.

## why

Dependabot has six open PRs against the released v0.6.0. Each was analysed instead of merged blindly: the four cargo bumps were applied together in an isolated sandbox and the whole core compiled and passed its 27 tests; the single compile break (sha2 0.11 no longer implements LowerHex on the digest) was fixed in a way that works with both 0.10 and 0.11. The two GitHub Actions bumps touch only the workflow files.

## non-goals

- No behaviour change: the digest formatting is byte-identical to the previous hex output
- No engine change, no contract change, no API change
- No registry publication

## slices

- global_gate: lint

### S1 — Cargo dependencies current + sha2 digest formatting
- **Status**: done
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`
- **Gate**: lint
- **Decisions**: The third changed source is core/src/engine/engine_manager_service.rs (the engine download manager): sha2 0.11 returns a fixed-size byte array that no longer implements LowerHex, so the digest is formatted byte by byte — identical lowercase hex, and the code compiles with sha2 0.10 and 0.11 alike. The path is listed here instead of in Files because delendai 0.4.4 strips the src/ segment from declared paths (parser bug), which would leave the proposal unable to close.
- acceptance:
  - "core/Cargo.toml requires lopdf 0.47, tungstenite 0.30, base64 0.23 and sha2 0.11, and core/Cargo.lock is regenerated for them"
  - "the engine digest is formatted byte by byte so it compiles with sha2 0.10 and 0.11 alike and still produces the same lowercase hex string"
  - "`cargo build --release` and `cargo test --release -- --test-threads=1` exit 0 in core/ (27 tests) and `bun run test:fixtures` exits 0 (7 native renders, qpdf oracle)"
- shipped-in: `22db3bc99c5a`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 9232e676dde5, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 3/3: (1) Cargo.toml pins lopdf=0.47/tungstenite=0.30/base64=0.23/sha2=0.11; Cargo.lock resolves lopdf 0.47.0, tungstenite 0.30.0, base64 0.23.1 (direct) and sha2 0.11.3 (2) engine_manager_service.rs download_verified() now pushes each byte as {byte:02x} (zero-padded lowercase), byte-identical to the old format!({:x}) GenericArray … (3) cargo build --release exit 0; cargo test --release --test-threads=1 exit 0 = 27 passed/0 failed; bun run test:fixtures exit 0 = 7/7 native renders, qpdf oracle…

### S2 — GitHub Actions current (checkout v7, cache v6)
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`, `.github/workflows/release.yml`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "all three workflows use actions/checkout@v7 and actions/cache@v6"
  - "the three workflows still parse and `bun tools/scripts/ci/workflows.script.ts` exits 0 (the CI audit rules still hold)"
- shipped-in: `22db3bc99c5a`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 9232e676dde5, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 2/2: (1) grep over .github/workflows/{pr,nightly,release}.yml shows every actions/checkout pinned @v7 and every actions/cache pinned @v6, with zero remaining @v4 (2) python3 yaml.safe_load parsed all three workflows (YAML_OK); bun tools/scripts/ci/workflows.script.ts exit 0 with 9/9 ok checks including "every toolbox-consum…

## acceptance

- core/Cargo.toml requires lopdf 0.47, tungstenite 0.30, base64 0.23 and sha2 0.11, and core/Cargo.lock is regenerated for them
- the engine digest is formatted byte by byte so it compiles with sha2 0.10 and 0.11 alike and still produces the same lowercase hex string
- `cargo build --release` and `cargo test --release -- --test-threads=1` exit 0 in core/ (27 tests) and `bun run test:fixtures` exits 0 (7 native renders, qpdf oracle)
- all three workflows use actions/checkout@v7 and actions/cache@v6
- the three workflows still parse and `bun tools/scripts/ci/workflows.script.ts` exits 0 (the CI audit rules still hold)
