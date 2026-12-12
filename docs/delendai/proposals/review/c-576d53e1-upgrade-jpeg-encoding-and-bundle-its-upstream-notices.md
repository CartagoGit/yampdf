---
id: c-576d53e1
title: "Upgrade JPEG encoding and bundle its upstream notices"
kind: chore
status: review
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T00:37:29.989Z
---

# c-576d53e1 — Upgrade JPEG encoding and bundle its upstream notices

## goal

Apply Dependabot PR #23 with tested PDF image fidelity and a release inventory derived from the exact Cargo dependency.

## why

The Rust toolchain accepts jpeg-encoder 0.7.1. The repository's six binary merge tests and twelve image-deduplication tests, including decoded PSNR at least 40 dB, passed in the isolated upgraded crate. The existing slim inventory embeds a stale encoder version whenever its Cargo dependency moves. The new crate provides separate MIT, Apache, and IJG notices.

## non-goals

- No renderer image quality, sampling, policy or public API change.
- No registry publication or deployment.

## slices

- global_gate: none

### S1 — Upgrade encoder and source its redistribution notices from the lockfile build
- **Status**: pending
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `tools/scripts/package/build-package.script.ts`, `docs/packaging.md`
- **Gate**: e2e
- **Decisions**: Keep the YamPdf quality and chroma configuration. Resolve the direct encoder dependency from locked Cargo metadata after compiling, copy all three upstream license notices to the slim archive, and use the exact dependency version and SPDX expression in the inventory. Avoid a second dependency version declaration.
- acceptance:
  - "`cargo test --locked --manifest-path core/Cargo.toml --test render_image_dedup_spec --test merge_binary_spec` exits 0 and checks decoded quality and lossless/parity paths."
  - "`cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0."
  - "`bun run package` and `bun run smoke` exit 0 and the slim archive includes the exact encoder version, SPDX expression and all upstream notice files in SHA256SUMS."
- ledger: {"activeMs":37731,"agent":"gpt-6.2-sol","at":"2026-12-11T00:43:21.731Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-576d53e1-S1/jpeg-encoder-notices","wallMs":37731}
- shipped-in: `1955086a49fe`

## acceptance

- `cargo test --locked --manifest-path core/Cargo.toml --test render_image_dedup_spec --test merge_binary_spec` exits 0 and checks decoded quality and lossless/parity paths.
- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.
- `bun run package` and `bun run smoke` exit 0 and the slim archive includes the exact encoder version, SPDX expression and all upstream notice files in SHA256SUMS.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T00:37:33.884Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-576d53e1-all/work"}
