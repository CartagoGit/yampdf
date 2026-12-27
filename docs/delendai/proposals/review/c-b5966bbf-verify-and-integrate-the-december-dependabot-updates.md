---
id: c-b5966bbf
title: "Verify and integrate the December Dependabot updates"
kind: chore
status: review
type: proposal
track: security
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T17:28:48.517Z
---

# c-b5966bbf — Verify and integrate the December Dependabot updates

## goal

Integrate the reviewed Rust and toolbox updates and certify their existing consumers.

## why

Four distinct dependency changes remain open and OpenSSL requires a paired lock refresh.

## non-goals

- No public registry writes or production deployment.
- No unrelated dependency upgrades.

## slices

- global_gate: none

### S1 — Refresh the Rust dependency lock from Dependabot
- **Status**: review
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`
- **Gate**: e2e
- **Decisions**: Apply the exact zip and libc changes from PRs #82 and #84 and the coordinated OpenSSL change from PR #83, which includes the identical openssl-sys update from #85.
- acceptance:
  - "`cargo check --locked --all-targets --features pdf-signatures --manifest-path product/yampdf/core/Cargo.toml` passes."
  - "`cargo test --locked --features pdf-signatures --manifest-path product/yampdf/core/Cargo.toml --test worker_signing_spec --test engine_download_budget_spec` passes."
  - "`bun run test:worker` passes."
- shipped-in: `234ae6a11ea8`
- ledger: {"activeMs":461793,"agent":"gpt-6.2-sol","at":"2026-12-27T17:37:48.793Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-b5966bbf-S1/rust-dependabot-refresh","wallMs":461793}
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Refresh the toolbox Debian digest
- **Status**: review
- **Files**: `docker/toolbox/Dockerfile`
- **Gate**: e2e
- **Decisions**: Adopt the exact Debian digest in PR #81 while preserving the existing single toolbox and its downloaded tool pins.
- acceptance:
  - "`bun run toolbox build` builds the existing toolbox from the new digest."
  - "`bun run test:fixtures` passes with the rebuilt toolbox."
- shipped-in: `9d18a3cb9636`
- ledger: {"activeMs":529000,"agent":"gpt-6.2-sol","at":"2026-12-27T17:38:47.233Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-b5966bbf-S2/toolbox-debian-refresh","wallMs":529000}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo check --locked --all-targets --features pdf-signatures --manifest-path product/yampdf/core/Cargo.toml` passes.
- `cargo test --locked --features pdf-signatures --manifest-path product/yampdf/core/Cargo.toml --test worker_signing_spec --test engine_download_budget_spec` passes.
- `bun run test:worker` passes.
- `bun run toolbox build` builds the existing toolbox from the new digest.
- `bun run test:fixtures` passes with the rebuilt toolbox.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T17:28:54.928Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-b5966bbf-all/work"}
