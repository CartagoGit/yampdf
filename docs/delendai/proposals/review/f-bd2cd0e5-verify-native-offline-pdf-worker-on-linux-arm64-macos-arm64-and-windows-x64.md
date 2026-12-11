---
id: f-bd2cd0e5
title: "Verify native offline PDF worker on Linux ARM64, macOS ARM64, and Windows x64"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T16:33:10.493Z
---

# f-bd2cd0e5 — Verify native offline PDF worker on Linux ARM64, macOS ARM64, and Windows x64

## goal

Establish native evidence for offline PDF operations on the three next planned targets without implying that browser rendering, Sass, signing, or packaged installation is portable yet.

## why

The current distributed SDK covers Linux x64 glibc. The core assumes Linux x64 raw syscall registers in two functions and currently has no native evidence on the other platforms. Public GitHub-hosted standard runners exist for the next three targets. Verify PDF-only jobs before expanding runtime and archive support. https://docs.github.com/en/actions/reference/runners/github-hosted-runners

## non-goals

- No install, render, Sass, Preview or signing support claim, and no new platform archive in this milestone.
- No Chromium provisioning, HTML rendering, Sass/SCSS compilation, Preview browser, or viewer support
- No PDF signature signing or verification portability claim; signing remains separately gated and currently Linux-only
- No package-registry publication

## slices

- global_gate: none

### S1 — Make the PDF-only worker portable without changing renderer policy
- **Status**: pending
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Use the existing Unix libc dependency for the two Linux calls and keep the non-Linux engine policy. Reject invalid process identifiers. Portability smoke reuses the existing worker contract corpus and spawns the actual binary with the renderer unavailable.
- acceptance:
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` exercises the real worker executable through merge, save, inspect, split and compose while the renderer is unavailable."
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --lib linux_pid_probe -- --test-threads=1` proves a stale Linux lock is distinguished from a live process, including permission denial and invalid PID values."
  - "`cargo build --release --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker --lib` and `bun run validate` pass locally. Native cross-target evidence is gathered by S2."
- ledger: {"activeMs":74049,"agent":"gpt-6.2-sol","at":"2026-12-11T19:27:39.049Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-bd2cd0e5-S1/run-worker-offline-across-platforms","wallMs":74049}
- shipped-in: `bfb979ef1ea1`

### S2 — Certify the offline worker on native GitHub runners
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `.github/workflows/pr.yml`, `docs/planning/06-quality-ci.md`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: e2e
- **Decisions**: Use standard ubuntu-24.04-arm, macos-15 and windows-2025 jobs when native or CI inputs require certification. Track the matrix outcome in the cumulative certifier so skipped, failed or cancelled applicable work never certifies a candidate. Keep cache separated by OS and architecture. The platform test runs directly with Rust and does not install a renderer or a toolbox. No support-matrix changes before hosted success.
- acceptance:
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes on all three native runner labels in the GitHub run corresponding to the exact delivered source."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` verifies that a failed or missing applicable matrix job fails certification, while a docs-only change reuses valid preceding coverage."
  - "`bun run validate` passes and the required CI aggregator reports the actual matrix outcome."
- criterion-evidence: 2 fail tools/scripts/ci/certification.spec.ts @091442c
- ledger: {"activeMs":40832,"agent":"gpt-6.2-sol","at":"2026-12-11T19:35:24.832Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-bd2cd0e5-S2/certify-native-offline-worker-platforms","wallMs":40832}
- shipped-in: `8412d39dbba5`

### S3 — Record hosted offline proof without expanding install support
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `docs/planning/support-matrix.json`, `docs/planning/es/support-matrix.json`, `docs/packaging.md`
- **Gate**: type
- **Decisions**: Only actual hosted proof earns an offline-worker support entry. Distinguish PDF-only operations, release archive availability, rendering, Sass, signing, SDK installation and their tested versions.
- acceptance:
  - "`bun run validate` passes and the support matrix distinguishes the exact native PDF-only evidence from the still deferred distribution and rendering combinations."
- ledger: {"activeMs":23901,"agent":"gpt-6.2-sol","at":"2026-12-11T20:38:25.901Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-bd2cd0e5-S3/record-native-offline-worker-evidence","wallMs":1396901}
- shipped-in: `4e3a48e03055`

## acceptance

- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` exercises the real worker executable through merge, save, inspect, split and compose while the renderer is unavailable.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --lib linux_pid_probe -- --test-threads=1` proves a stale Linux lock is distinguished from a live process, including permission denial and invalid PID values.
- `cargo build --release --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker --lib` and `bun run validate` pass locally. Native cross-target evidence is gathered by S2.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes on all three native runner labels in the GitHub run corresponding to the exact delivered source.
- `bun test tools/scripts/ci/certification.spec.ts --bail` verifies that a failed or missing applicable matrix job fails certification, while a docs-only change reuses valid preceding coverage.
- `bun run validate` passes and the required CI aggregator reports the actual matrix outcome.
- `bun run validate` passes and the support matrix distinguishes the exact native PDF-only evidence from the still deferred distribution and rendering combinations.
