---
id: x-8a66f90a
title: "The native core builds on any machine through the ONE toolbox image, and no machine needs a host Rust toolchain"
kind: fix
status: ready
type: proposal
track: infra
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T08:13:15.903Z
---

# x-8a66f90a — The native core builds on any machine through the ONE toolbox image, and no machine needs a host Rust toolchain

## goal

Make the Rust core buildable and the preview runnable on every machine that has Docker, by giving the ONE toolbox image a pinned Rust toolchain and by resolving every native artifact through one honest helper: an explicit override, then a prebuilt artifact, then the host cargo, then the toolbox image.

## why

The preview compiles the Rust core on demand with `cargo build --release` on the host. A machine without a Rust toolchain dies with a generic 'native core build failed (cargo)' that hides the real cause ('cargo: command not found'), while the very same checkout runs on another machine that happens to have Rust installed. The repository already promises the opposite: the README's Environment section and PROJECT-POLICY §3 state that a tool missing from the host runs inside ONE reusable Docker toolbox image and that no invasive host install happens. That promise is broken for Rust: the toolbox image carries php, qpdf, python, sass and node but no Rust, and no rust-toolchain file pins the toolchain version anywhere, so even the CI runner compiles with whatever cargo it happens to ship. The shipped library stays Rust-free for consumers (the slim TAR carries prebuilt yampdf-worker, yampdf-engine and libyampdf.so, and the bindings never compile); the gap is the developer and preview path, and it is exactly the path a new contributor or a second machine takes.

## non-goals

- No second Docker image and no Rust installation on the host.
- No change to the neutral job contract, the binding APIs or the shipped package layout.
- No claim of macOS or Windows support: those platforms stay deferred until native runners exist.
- No bundling of the HTML engine: the Chrome-for-Testing redistribution review is still open, so the engine stays explicitly provisioned.
- No rewrite of the core in another language and no replacement of cargo as the Rust build system.

## slices

- global_gate: none

### S1 — The ONE toolbox image carries the pinned Rust toolchain and the core builds inside it when the host has none
- **Status**: pending
- **Files**: `docker/toolbox/Dockerfile`, `new:rust-toolchain.toml`, `new:tools/scripts/rust/native-toolchain.helper.ts`, `tools/scripts/rust/build.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: The toolbox image installs the Rust toolchain whose version is pinned by `rust-toolchain.toml`, so the host and the container compile the same crate with the same compiler. The pinned version lives in ONE file at the repository root, read by cargo itself. A new shared helper resolves the toolchain in a fixed order: an explicit override, then the host cargo, then the toolbox image; the helper reports WHICH toolchain produced the artifacts. When the host has no cargo, the identical cargo build runs inside the ONE toolbox image and the artifacts land in `core/target/release` owned by the invoking user, so the host can load them. No Rust is installed on the host and no second image is created. When neither cargo nor Docker is available, the failure names both routes instead of claiming the build failed.
- acceptance:
  - "`command -v cargo` exits non-zero on this host and `bun run build` exits 0 and `core/target/release/libyampdf.so`, `core/target/release/yampdf-worker` and `core/target/release/yampdf-engine` exist"
  - "`bun run build` exits 0 and prints whether the artifacts came from the host cargo or from the toolbox image"
  - "`bun x tsc --noEmit` and `bun run validate` exit 0"

### S2 — Every native artifact resolution is explicit: override, prebuilt artifact, host cargo, toolbox image
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/rust/native.helper.ts`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/package/build-package.script.ts`
- **Gate**: e2e
- **Decisions**: The preview, the engine provisioning tool and the package builder all resolve the native artifacts through the shared helper, so no script keeps its own private cargo call. The resolution order is fixed and observable: an explicit `YAMPDF_NATIVE` or `YAMPDF_WORKER` override wins, then an artifact that already exists, then the host cargo, then the toolbox image. A missing cargo is reported as a missing cargo with the two working routes, never as a failed build. The package builder keeps producing the same slim TAR from the same sources; only the way it obtains the binaries changes.
- acceptance:
  - "`bun run preview` starts on a host without cargo and the preview answers a render request with the native diagnostic it owns"
  - "`bun tools/scripts/engine/fetch-engine.script.ts status` exits 0 on a host without cargo and prints the engine status"
  - "`bun x tsc --noEmit` and `bun run validate` exit 0"

## acceptance

- `command -v cargo` exits non-zero on this host and `bun run build` exits 0 and `core/target/release/libyampdf.so`, `core/target/release/yampdf-worker` and `core/target/release/yampdf-engine` exist
- `bun run build` exits 0 and prints whether the artifacts came from the host cargo or from the toolbox image
- `bun x tsc --noEmit` and `bun run validate` exit 0
- `bun run preview` starts on a host without cargo and the preview answers a render request with the native diagnostic it owns
- `bun tools/scripts/engine/fetch-engine.script.ts status` exits 0 on a host without cargo and prints the engine status
- `bun x tsc --noEmit` and `bun run validate` exit 0

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-09T08:13:17.381Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/x-8a66f90a-all/rust-toolchain-toolbox"}
