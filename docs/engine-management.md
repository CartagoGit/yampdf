# Engine management (phase 1: verified fixed pin)

## Trust model (honest)

Phase 1 is a **verified fixed version**, exactly as the security doc phases it
(`docs/planning/05-runtime-security.md`): the pin is an exact Chrome for
Testing headless-shell version + its SHA-256 digest
recorded in `product/yampdf/core/toolchain/chrome-headless-shell.json`. The digest is the trust anchor;
there is **no signature verification yet** and this document does not claim
otherwise. Phase 2 (auto / latest-compatible policies, signed metadata, TUF
or an audited updater library, revocation feeds) is **deferred** and will
land as its own proposal with CI-validated upstream candidates.

## Policies

| Policy | Behavior |
|---|---|
| `pinned` (default) | Use the provisioned engine; if absent, download the exact pin, verify SHA-256 + size cap, extract traversal-safe, activate atomically. |
| `offline` | NEVER query the network. Provisioned engine → use it; absent → honest `ENGINE_UNAVAILABLE`. No fake "latest". |

`auto` / `latest-compatible` are **not implemented** (phase 2). The contract's
`enginePolicy` field accepts `pinned` | `offline` today.

## Guarantees (tested in `product/yampdf/core/tests/engine_trust_spec.rs`)

- Download to a temporary dir under the engine cache; hard size cap (512 MB).
- Streaming SHA-256 **before** extraction or execution; mismatch →
  `ENGINE_VERSION_MISMATCH`, nothing activated, temp removed.
- Inter-process lock (`O_EXCL` + owner-pid stale detection): concurrent
  provisioning serializes; the second process finds the activated engine.
- Traversal-safe extraction: zip entries escaping the destination or
  symlinks → `SECURITY_POLICY`.
- Atomic activation: extracted tree renamed into place; previous valid
  version kept under `engine.prev/` for recovery on future bumps.
- `engine.lock.json` records version + digest + activation time.
- Revoked pins are never activated (`SECURITY_POLICY`).
- Interrupted downloads leave no active engine (temp dir removed in
  `finally`; activation only after full verification).
- The binary is smoke-run (`--version`) before activation.

## Surfaces

- Library: `ensureEngine(policy)` / `engineStatus(policy)` from
  `product/yampdf/core/src/engine/engine_manager_service.rs`; the planner resolves the engine through it
  (explicit `chrome` option still wins).
- Tool: `bun tools/scripts/engine/fetch-engine.script.ts` (thin CLI over the
  manager; `YAMPDF_ENGINE_POLICY=offline` honored).
- Explicit override: `YAMPDF_ENGINE` / `enginePath` option — an approved
  binary path, never a PATH search, never a download on import.

## Cache layout

Managed targets include Linux GNU x64, Linux GNU ARM64, macOS ARM64 and
macOS Intel. Each target records its versioned official archive URL, SHA-256,
archive root and executable. Linux x64 retains the
`chrome-headless-shell-linux64/` cache path. Linux ARM64 uses
`chrome-headless-shell-linux-arm64/`. macOS uses
`chrome-headless-shell-mac-arm64/` or `chrome-headless-shell-mac-x64/`.
Other targets require an explicit `YAMPDF_ENGINE` or `YAMPDF_CHROME` override.

The [native consumer workflow](https://github.com/CartagoGit/yampdf/actions/workflows/native-consumer.yml)
checks SDK installation and the corresponding worker's offline render on
Linux ARM64 and both macOS architectures. The macOS runs use the default
browser sandbox.

`.cache/yampdf/engine/` (gitignored): the target-specific binary directory,
`engine.lock.json`, `.lock`, `engine.prev/` (recovery), transient `.tmp-*`.

## What this is NOT

- Not a demonstration of security beyond the tested negative cases
  (corrupt download, wrong checksum, offline, concurrent, revoked,
  traversal). Passing tests ≠ demonstrated security (security doc).
- No resident update process; no network call per label (a job pins its
  version at start; provisioning happens once, before the first render).
- No engine redistribution in packages (license review pending, docs/packaging.md).