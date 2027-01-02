---
id: c-c5e984dc
title: "Verify the refreshed zip 9.10.1 Dependabot patch"
kind: chore
status: review
type: proposal
track: security
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T17:43:51.886Z
---

# c-c5e984dc — Verify the refreshed zip 9.10.1 Dependabot patch

## goal

Certify the newly proposed zip patch for the bounded archive reader.

## why

Dependabot reused PR 82 for a new patch after the previous zip 9.10.0 update landed.

## non-goals

- No public registry writes or production deployment.
- No unrelated dependency upgrades.

## slices

- global_gate: none

### S1 — Apply the updated zip patch from Dependabot
- **Status**: review
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`
- **Gate**: e2e
- **Decisions**: Use the exact pin and lock checksum from the new PR #82 head e237a6d8a5ae. Keep the existing feature set and the bounded archive reader.
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` passes."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test engine_download_budget_spec` passes."
  - "`bun run test:worker` passes."
- shipped-in: `969564ee7289`
- ledger: {"activeMs":340749,"agent":"gpt-6.2-sol","at":"2026-12-27T17:50:57.749Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c5e984dc-S1/zip-9-10-1-refresh","wallMs":340749}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` passes.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test engine_download_budget_spec` passes.
- `bun run test:worker` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T17:43:57.239Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c5e984dc-all/work"}
