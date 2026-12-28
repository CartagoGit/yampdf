---
id: x-62070184
title: "Allow an explicitly approved system Chromium sandbox helper without changing renderer identity"
kind: fix
status: review
type: proposal
track: runtime
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T14:18:24.766Z
---

# x-62070184 — Allow an explicitly approved system Chromium sandbox helper without changing renderer identity

## goal

Keep the pinned managed renderer on hosts where Chromium requires a vendor-installed system sandbox helper, and pass the same opt-in through all generated SDK worker environments.

## why

The exact npm artifact failed on Ubuntu 24.04 x64 and ARM64 with no usable sandbox and a denied namespace probe. Chromium documents a system-installed sandbox helper for this case. The released SDK strips that helper's raw environment variable, so product support needs a narrow explicit opt-in rather than arbitrary browser environment forwarding.

## non-goals

- Disabling host security or Chromium isolation, installing software from the SDK, accepting arbitrary helper paths, changing default browser selection, publishing packages or claiming Ubuntu support before hosted qualification.

## slices

- global_gate: none

### S1 — Validate the system helper in Rust and regenerate worker environment projections
- **Status**: review
- **DependsOn**: [x-2dd9ea1d]
- **Files**: `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/toolchain/worker-environment.json`, `product/yampdf/bindings/python/src/yampdf/worker_environment_constant.py`, `product/yampdf/bindings/php/src/WorkerEnvironmentConstant.php`, `product/yampdf/bindings/go/worker_environment.go`, `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerEnvironmentConstant.java`, `product/yampdf/bindings/dotnet/src/WorkerEnvironment.g.cs`, `product/yampdf/bindings/ruby/lib/yampdf/worker_environment_constant.rb`, `docs/engine-management.md`, `product/yampdf/bindings/ts/test/distribution.test.ts`
- **Gate**: type
- **Decisions**: Expose YAMPDF_CHROMIUM_SYSTEM_SANDBOX only as an explicit Linux opt-in. Accept the fixed system package helper only if the helper and ancestor path are root-owned and protected, and its executable mode is 4755. Refuse an opt-in when Chromium sandboxing is disabled. Pass the fixed path only to the browser child. The pinned Chromium distribution and all default behavior stay in their existing trust model.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib system_sandbox` and `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib render_service::tests`."
  - "Run `bun tools/scripts/bindings/worker-environment.script.ts --check`, `bun run validate`, and the focused worker environment tests."
- shipped-in: `58ac11013862`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib system_sandbox` and `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib render_service::tests`.
- Run `bun tools/scripts/bindings/worker-environment.script.ts --check`, `bun run validate`, and the focused worker environment tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":163565,"agent":"gpt-6.2-sol","at":"2026-12-28T14:18:30.657Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-62070184-all/noble-native-sandbox-helper","wallMs":163565}
