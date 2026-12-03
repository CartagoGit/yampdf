# Packaging (roadmap S6 — PROVISIONAL)

## What ships today

`bun tools/scripts/package/build-package.script.ts` builds
`dist/yampdf-linux-x64-<version>-slim.tar.gz`:

- `yampdf-worker` — the NATIVE Rust contract worker (framed protocol v0;
  no Bun/Node needed at install time). The provisional TS core was retired
  (r-6d636c78); cargo `--release` builds the shipped binaries.
- `yampdf-engine` — native engine manager (`status|ensure|pin`).
- `libyampdf.so` + `include/yampdf.h` — the Rust core C ABI for native
  consumers (TS binding: `YAMPDF_NATIVE` or repo build path).
- `core/contract/job.schema.json` — the neutral contract of record.
- `bindings/{ts,python,php}` — thin adapters over the native worker.
- `LICENSE` (BSD-3-Clause), `THIRD-PARTY.md`, `SHA256SUMS`, `README.md`.

`bun tools/scripts/package/smoke-install.script.ts` extracts the TAR to a
temp dir OUTSIDE the repo and verifies: checksums, honest
`ENGINE_UNAVAILABLE` without a provisioned engine, a real PDF render with an
explicit `YAMPDF_ENGINE`, and packaged `inspect` (in-process lopdf).

## Slim vs full

- **slim (ships now)**: no HTML runtime bundled. The engine is provisioned
  explicitly (`YAMPDF_ENGINE`, or the pinned fetch script in a repo checkout).
  Never a PATH search, never a download on import. Pure PDF operations
  (merge/split/inspect) run in-process via lopdf — no Docker. scss/sass
  compilation (Dart Sass) and compose imposition (pypdf) use the
  `yampdf-toolbox` image; docker CLI required for those.
- **full (deferred)**: bundling chrome-headless-shell requires reviewing the
  Chrome for Testing redistribution terms (product doc: "Do not claim Chrome
  for Testing can be redistributed without reviewing the applicable license
  and terms"). Until that review is done and recorded, no full TAR is built
  and no redistribution is claimed. The honest failure without an engine is
  `ENGINE_UNAVAILABLE`.

## Platforms

- **Linux x64 glibc**: built and smoke-tested on this machine (WSL2 Debian
  bookworm family). The native binaries target the build host's platform.
- **macOS ARM64 / Windows x64**: DEFERRED — no native runners available here.
  Docker/Linux builds do not prove macOS/Windows (integrations doc). No
  support claimed until native installation tests pass (S8 gate).

## Layout resolution (rust-core/src/engine_service.rs)

1. `YAMPDF_HOME` (explicit install dir containing the `core/` marker).
2. `CARGO_MANIFEST_DIR` / cwd walk-up to the repo root (native binaries).
Engine: `YAMPDF_ENGINE` → `<home>/.cache/yampdf/engine/…` →
`<home>/engine/chrome-headless-shell` (packaged) → worktree walk-up.
Missing engine = `null` = honest `ENGINE_UNAVAILABLE`, never a guess.

## Registry publication

None yet. npm/PyPI/Packagist publication is permission-gated (S8) and
requires the owner's explicit approval; packages are workspace/TAR-local.