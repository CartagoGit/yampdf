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

## Set up an installed SDK

The native worker handles merge, split, inspect, and other PDF operations
without Chromium. HTML rendering needs a browser. Installing an SDK or
provisioning its worker does not download a browser during import, install,
worker startup, inspect, merge, or PDF-only work. For an installed SDK, the
first valid HTML render with an omitted policy provisions the exact managed pin
into the private user cache; source checkouts retain their pinned default.

To use an explicit browser instead of managed provisioning, install Chromium
through a source you trust and set `YAMPDF_ENGINE` to its absolute executable
path before starting your app. This is optional on managed targets and is the
fallback on targets without a managed pin. This POSIX example uses Chromium
installed at `/usr/bin/chromium`.

```sh
export YAMPDF_ENGINE=/usr/bin/chromium
node app.mjs
```

In PowerShell, use the actual path to your installed executable.

```powershell
$env:YAMPDF_ENGINE = 'C:\tools\chromium\chrome.exe'
node .\app.mjs
```

The same environment variable works for the other installed SDKs.
`YAMPDF_CHROME` is an alternative if `YAMPDF_ENGINE` is unset. An explicit
path is the operator's approval of that browser. YamPdf's managed pin
verification applies to the managed cache.

For example, the published npm 0.13.1 SDK produced and inspected a one-page
PDF in Alpine 3.25.0 with the x64 musl worker and Chromium 159.0.8154.58
installed through Alpine. This example used the explicit path above.
Alpine is outside the managed browser target list.

## System Chromium sandbox helper on Linux

On a Linux host where a managed headless browser cannot start its sandbox,
a process can opt into the helper supplied by its system's Google Chrome
package with `YAMPDF_CHROMIUM_SYSTEM_SANDBOX=1`. The worker still uses
the verified managed headless renderer. It accepts only the system helper at
`/opt/google/chrome/chrome-sandbox` with root ownership, protected parent
directories and executable mode `4755`. The option requires Chromium
sandboxing and does not change host security policy. The browser child receives
the validated system path only on opt-in. The worker does not use a raw
`CHROME_DEVEL_SANDBOX` value from the calling environment.

The managed start failed on both Ubuntu 24.04 runner architectures with
a denied user namespace probe and no usable Chromium sandbox.
The first system helper candidate rejected the hosted images' writable
`/opt` path. The exact x64 and ARM64 image recipes make `/opt` recursively
writable. The dedicated candidate workflow removes group and other write
permissions from the root-owned vendor directories on its disposable
runners before testing. The runtime keeps the same check, and the host's
AppArmor namespace restriction stays enabled. This private candidate
qualification is separate from ordinary public package installation.
[Hosted x64 image recipe](https://github.com/actions/runner-images/blob/ubuntu24/20261129.29/images/ubuntu/scripts/build/configure-system.sh#L12-L15)
· [Hosted ARM64 image recipe](https://github.com/actions/runner-images/blob/ubuntu24-arm64/20261213.212/images/ubuntu/scripts/build/configure-system.sh#L12-L15).
[Chromium sandbox documentation](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md)
· [Ubuntu 24.04 diagnostic](https://github.com/CartagoGit/yampdf/actions/runs/52312355462).

The [verified private candidate](https://github.com/CartagoGit/yampdf/actions/runs/52317130234)
used source revision `c0bd4552befea95e2e4301abef8baa50823c78c3`, managed headless shell
`158.0.8127.107` and the helper from Google Chrome package
`159.0.8154.112-1`. Both Ubuntu 24.04 jobs checked the host namespace
restriction before and after the render, verified the helper digest and
installed the real npm candidate. Each managed render produced a single
120 mm by 60 mm PDF within the test tolerance and left no owned browser
processes. This evidence covers the exact pair and the explicit opt-in.
The npm version published when these tests ran predates that opt-in.

| Native candidate | Hosted ZIP SHA-256 |
| --- | --- |
| [`linux-x64-glibc`](https://github.com/CartagoGit/yampdf/actions/runs/52317130234/job/161802188261) | `c8e30ffb9704d21a4fd71d12424e0a4bbc54b7450025c63f0c007a57d2de8123` |
| [`linux-arm64-glibc`](https://github.com/CartagoGit/yampdf/actions/runs/52317130234/job/161802189079) | `10214ab4ab9a7f39f474e1b6b076bf8c878049f4d72ff2f66f30be67d370fed5` |

## Managed provisioning policies

The render contract applies these policies. The selected worker owns the
behavior; older independently adopted workers retain their original policy.

| Policy | Behavior |
|---|---|
| omitted (installed SDK with current worker) | First valid HTML render provisions the exact managed pin in the private user cache; warm calls reuse the verified activation. |
| omitted (recognized source or explicit legacy layout) | Use the pinned cache without downloading during rendering. |
| `managed` | Permit verified first-use provisioning for a valid HTML render; global offline still prevents downloads. |
| `pinned` | Use the verified cache or an explicit approved browser; a cold cache without an override fails closed without provisioning. |
| `offline` | Never download a browser. Use the verified cache or an explicit approved browser; otherwise return `ENGINE_UNAVAILABLE`. |

The render contract accepts `pinned`, `offline`, and `managed` in `enginePolicy`.
Rendering uses an explicit configured browser or verifies an existing managed
cache. `managed` permits first-use provisioning for installed consumers;
global offline still prevents downloads. Browser provisioning does not authorize
document network access; the job's network permission is separate. To prepare
the managed cache from a
YamPdf checkout, run `bun run fetch-engine` before rendering. The engine-manager
CLI's explicit `ensure pinned` operation also provisions the pin; it is distinct
from a render using `enginePolicy: pinned`, which never provisions it. An explicit
browser remains operator-approved rather than a managed activation.

## Guarantees (tested in `product/yampdf/core/tests/engine_trust_spec.rs`)

- Download to a temporary dir under the engine cache; hard size cap (512 MB).
- Streaming SHA-256 **before** extraction or execution; mismatch →
  `ENGINE_VERSION_MISMATCH`, nothing activated, temp removed.
- A kernel-backed file lock serializes provisioning on Windows, macOS, and
  Linux. If a worker exits unexpectedly, the operating system releases the
  lock so the next worker can resume provisioning.
- Traversal-safe extraction: zip entries escaping the destination or
  symlinks → `SECURITY_POLICY`.
- Atomic activation: extracted tree renamed into place; previous valid
  version kept under `engine.prev/` for recovery on future bumps.
- `engine.lock.json` records version + digest + activation time.
- Revoked pins are never activated (`SECURITY_POLICY`).
- Interrupted downloads leave no active engine (temp dir removed in
  `finally`; activation only after full verification).
- The binary is smoke-run (`--version`) before activation.

## Engine entry points

- The core's `ensure_engine_managed(policy)` provisions the verified pin.
  `engine_status(policy)` reports the status of the managed cache.
- `bun run fetch-engine` is the project command for explicit provisioning
  from a source checkout. It honors `YAMPDF_ENGINE_POLICY=offline`.
- An SDK can also pass an approved browser with its engine option where
  available. Render jobs resolve the configured engine without searching
  the executable path.

## Cache layout

Managed targets include Linux GNU x64, Linux GNU ARM64, macOS ARM64,
macOS Intel and Windows x64. Each target records its versioned official archive
URL, SHA-256, archive root and executable in the
[engine manifest](../product/yampdf/core/toolchain/chrome-headless-shell.json).
Other targets require an explicit `YAMPDF_ENGINE` or `YAMPDF_CHROME` override.

The Linux GNU ARM64 archive was independently checked on 2026-12-14: after
downloading the manifest URL, `sha256sum --check` accepted
`efa5fb5763113b9ef27ca815ec53550e20626c033681a59a7f00bbbde7a59bcd`, and
`readelf -h chrome-headless-shell-linux-arm64/chrome-headless-shell` reported
`ELF64`, little-endian data and `AArch64`. This verifies archive identity and
executable architecture; it is not a claim of local ARM64 execution.

The Linux worker arms a parent-death signal for the headless browser before
launch. The startup hook rejects a missing worker or changed parent before
executing the browser. The native consumer workflow exercises the directly
owned process on both Linux x64 and Linux ARM64.
[Linux parent-death signal](https://man7.org/linux/man-pages/man2/PR_SET_PDEATHSIG.2const.html)

Windows x64 verifies and renders through a private, noninheritable Job Object.
The process belongs to the job from creation. Closing the owner also closes
the job, terminating its processes even when the owner cannot run cleanup.
A Windows runtime that refuses job assignment receives an engine startup error.

The [native consumer workflow](https://github.com/CartagoGit/yampdf/actions/workflows/native-consumer.yml)
checks local npm installation, offline rendering with the matching worker,
and the HTML/CSS Preview on Linux GNU x64, Linux GNU ARM64, both macOS
architectures and Windows x64. The macOS and Windows runs use the default
browser sandbox. The [support matrix](planning/support-matrix.json) records
exact platform evidence. The
[Windows x64 qualification](https://github.com/CartagoGit/yampdf/actions/runs/48911248418)
also checks the lifetime of a live child and descendant, and prints a document
from a path containing spaces and non-ASCII characters.

`.cache/yampdf/engine/` (gitignored) contains the target-specific binary
directory, `engine.lock.json`, the persistent mutex file `.provision.lock`,
a temporary `.lock/` directory, `engine.prev/` for recovery, and temporary
`.tmp-*` directories.

The `.lock/` directory also keeps earlier YamPdf workers from provisioning
the same cache concurrently. A `.lock` file from an earlier release is
preserved when its ownership cannot be verified. If such a file remains after
a crash, confirm that no earlier worker is provisioning this cache before
removing the legacy file and retrying.

## What this is NOT

- Not a demonstration of security beyond the tested negative cases
  (corrupt download, wrong checksum, offline, concurrent, revoked,
  traversal). Passing tests ≠ demonstrated security (security doc).
- No resident update process; no network call per label (a job pins its
  version at start; provisioning happens once, before the first render).
- No engine redistribution in packages (license review pending, docs/packaging.md).
