# Packaging (roadmap S6 — PROVISIONAL)

## What ships today

`bun tools/scripts/package/build-package.script.ts` builds
`dist/yampdf-linux-x64-<version>-slim.tar.gz`:

- `yampdf-worker` — the contract worker compiled with `bun build --compile`
  (self-contained; no Bun/Node needed at install time).
- `core/` — neutral contract, planner, PDF backend, styles compiler (TS
  sources; the TS binding consumes them).
- `bindings/{ts,python,php}` — functional wrappers over the worker.
- `tools/scripts/pdf/impose.script.py` — compose helper (pypdf, toolbox).
- `LICENSE` (BSD-3-Clause), `THIRD-PARTY.md`, `SHA256SUMS`, `README.md`.

`bun tools/scripts/package/smoke-install.script.ts` extracts the TAR to a
temp dir OUTSIDE the repo and verifies: checksums, honest
`ENGINE_UNAVAILABLE` without a provisioned engine, a real PDF render with an
explicit `YAMPDF_ENGINE`, and packaged `inspect` (qpdf via the toolbox).

## Slim vs full

- **slim (ships now)**: no HTML runtime bundled. The engine is provisioned
  explicitly (`YAMPDF_ENGINE`, or the pinned fetch script in a repo checkout).
  Never a PATH search, never a download on import. Pure PDF operations need
  the `yampdf-toolbox` Docker image (qpdf + pypdf) and the docker CLI.
- **full (deferred)**: bundling chrome-headless-shell requires reviewing the
  Chrome for Testing redistribution terms (product doc: "Do not claim Chrome
  for Testing can be redistributed without reviewing the applicable license
  and terms"). Until that review is done and recorded, no full TAR is built
  and no redistribution is claimed. The honest failure without an engine is
  `ENGINE_UNAVAILABLE`.

## Platforms

- **Linux x64 glibc**: built and smoke-tested on this machine (WSL2 Debian
  bookworm family). The compiled worker targets the build host's platform.
- **macOS ARM64 / Windows x64**: DEFERRED — no native runners available here.
  Docker/Linux builds do not prove macOS/Windows (integrations doc). No
  support claimed until native installation tests pass (S8 gate).

## Layout resolution (core/paths.helper.ts)

1. `YAMPDF_HOME` (explicit install dir containing `core/`).
2. Module-relative (repo) or `process.execPath` dir (compiled binary).
Engine: `YAMPDF_ENGINE` → `<home>/.cache/yampdf/engine/…` →
`<home>/engine/chrome-headless-shell` (packaged) → worktree walk-up.
Missing engine = `null` = honest `ENGINE_UNAVAILABLE`, never a guess.

## Registry publication

None yet. npm/PyPI/Packagist publication is permission-gated (S8) and
requires the owner's explicit approval; packages are workspace/TAR-local.