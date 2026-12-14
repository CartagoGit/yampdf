---
id: c-c764a900
title: "c-97a0a9a6 S1 follow-up: Upgrade serde_json to the RustSec patched release"
kind: chore
status: ready
type: proposal
track: security
date: 2026-12-14
follows: c-97a0a9a6 S1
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

### S1 — Repair the review scope for the verified serde_json upgrade
- **Status**: pending
- **Files**: `docs/delendai/proposals/review/c-97a0a9a6-c-222078ef-s1-follow-up-upgrade-serde-json-to-the-rustsec-patched-release.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157. — proven by a spec `delendai work deliver` runs"

## acceptance

- `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.
