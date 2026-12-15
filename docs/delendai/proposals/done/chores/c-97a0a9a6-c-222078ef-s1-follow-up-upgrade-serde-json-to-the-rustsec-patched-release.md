---
id: c-97a0a9a6
title: "c-222078ef S1 follow-up: Upgrade serde_json to the RustSec patched release"
kind: chore
status: done
type: proposal
track: security
date: 2026-12-13
follows: c-222078ef S1
shipped-in:
  - "ed5e4afa2e05"
---

# c-97a0a9a6 — c-222078ef S1 follow-up: Upgrade serde_json to the RustSec patched release

## goal

Meet the criteria mai-code-2-flash found unmet in c-222078ef S1:

- `cargo tree --locked --manifest-path core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.: the literal command fails with `manifest path core/Cargo.toml does not exist`; the manifest was renamed to product/yampdf/core/Cargo.toml. The equivalent real-path run resolves only serde_json v1.0.157, so the upgrade itself holds but the acceptance path is stale
- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.: the literal command fails on the same removed core/Cargo.toml path; cargo check --locked --all-targets on product/yampdf/core/Cargo.toml exited 0

## why

The review of c-222078ef S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-222078ef: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Upgrade serde_json to the RustSec patched release
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `docs/delendai/proposals/ready/chores/c-97a0a9a6-c-222078ef-s1-follow-up-upgrade-serde-json-to-the-rustsec-patched-release.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157."
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0."
- ledger: {"activeMs":179942,"agent":"gpt-6-luna","at":"2026-12-14T02:08:25.942Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-97a0a9a6-S1/serde-json-evidence","wallMs":2243942}
- shipped-in: `ed5e4afa2e05`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- follow-up: c-c764a900
- review-log: requested_changes by deepseek-v4.1-flash — Behavior is verified, but the declared Files are stale after the proposal record moved; the implementer must amend Files.; unmet: `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157. => The command passes (single serde_json v1.0.157), but the slice declares docs/delendai/proposals/ready/chores/c-97a0a9a6-...md, which no longer exists on develop: it was renamed to docs/delendai/proposals/in-progress/... by 54f4da403feb. The declared file set is therefore stale and the slice record must be amended before approval.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/c-97a0a9a6-S1/serde-json-evidence on develop (refs/heads/wip/implement/gpt-6-luna/c-97a0a9a6-S1/serde-json-evidence) (ed5e4afa2e05fede299b543e1bee8a30cc29586e), opened by deepseek-v4.1-flash

## acceptance

- `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.
- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0.
