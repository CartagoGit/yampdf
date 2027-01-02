---
id: c-c764a900
title: "c-97a0a9a6 S1 follow-up: Upgrade serde_json to the RustSec patched release"
kind: chore
status: done
type: proposal
track: security
date: 2026-12-14
follows: c-97a0a9a6 S1
shipped-in:
  - "bcdb6021cdf7"
---

# c-c764a900 — c-97a0a9a6 S1 follow-up: Upgrade serde_json to the RustSec patched release

## goal

Meet the criteria deepseek-v4.1-flash found unmet in c-97a0a9a6 S1:

- `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.: The command passes (single serde_json v1.0.157), but the slice declares docs/delendai/proposals/ready/chores/c-97a0a9a6-...md, which no longer exists on develop: it was renamed to docs/delendai/proposals/in-progress/... by 54f4da403feb. The declared file set is therefore stale and the slice record must be amended before approval.

## why

The review of c-97a0a9a6 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-97a0a9a6: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify the patched serde_json dependency on the current checkout
- **Status**: done
- **Files**: `docs/quality.md`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json resolves only serde_json 1.0.157."
  - "The follow-up records the audited manifest and lockfile, the shipped commit, and why the historical proposal path moved."
- ledger: {"activeMs":382723,"agent":"gpt-6-luna","at":"2026-12-14T10:08:18.723Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-c764a900-S1/c-97a0a9a6-s1-follow-up-upgrade-serde-json-to","wallMs":382723}
- shipped-in: `bcdb6021cdf7`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at bcdb6021cdf7, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact command in G47: exit 0, the inverse tree shows exactly one node "serde_json v1.0.157" with yampdf v0.10.3 as its only dependent (normal and build… (2) The shipped commit bcdb6021cdf7 adds the "Rust dependency verification" section to docs/quality.md that records all three: it names the audited manifest and co… — Candidate bcdb6021cdf7 verified ancestor of G47 HEAD. Gate e2e satisfied by the cargo tree command itself (exit 0, single version); docs criterion verified against the shipped diff (docs/quality.md +9 lines). No test suites required beyond the dependency-tree check.

## acceptance

- `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.

## verification

The locked dependency tree on integration commit `b2487fda4df2f3e3de4845c7a58f0e9f47b45c1b` resolved `serde_json v1.0.157` for both the core and its build dependencies. The audited blobs were `7cddb1fd556b92962087349315d85a679bc1896e` for `product/yampdf/core/Cargo.toml` and `6dac24e2fa672cb83ec371c1625496a3c899abbc` for its lockfile.

The delivered parent commit `ed5e4afa2e05fede299b543e1bee8a30cc29586e` is an ancestor of that integration commit. Its proposal file moved out of the ready queue as part of the DelendAI lifecycle, so the historical path describes the review record at that stage. This follow-up anchors the verification to the manifest and lockfile.
- cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json resolves only serde_json 1.0.157.
- The follow-up records the audited manifest and lockfile, the shipped commit, and why the historical proposal path moved.
