# Packaging (contract v0)

## GitHub Packages

The [SDK directory](../README.md#install-yampdf) links to the primary registries. GitHub lists only packages hosted on its own service. Use the primary registry for ordinary installations.

The GitHub Packages workflow compares verified publication versions on develop. A new Maven Central, NuGet or RubyGems receipt selects only its matching mirror. The job checks the primary project and component tags against main and verifies the archive sizes and SHA-256 values before uploading. It checks the linked repository and version afterwards. An existing linked version is skipped.

For an existing receipt, open **Actions → GitHub Packages → Run workflow**, select **develop**, choose **java**, **dotnet** or **ruby**, and run it once. Check the reported visibility in the job log. A private package needs an explicit visibility change in its package settings before it is public. Do not copy a personal token into this workflow. The job uses the ephemeral GitHub Actions token.

GitHub requires a scoped name for npm. The existing unscoped npm package remains the canonical install. PyPI, Packagist, crates.io and Go modules retain their original channels. C and C++ share a native archive under the corresponding core release.

## What ships today

Run `bun run toolbox build` to prepare the pinned Sass runtime, then
`bun run package` to build `dist/yampdf-linux-x64-<version>-slim.tar.gz`.
The one project toolbox is a build dependency.

- `yampdf-worker` — the native Rust contract worker (framed protocol v0;
  no Bun/Node needed at install time). cargo `--release` builds the shipped
  binaries from `product/yampdf/core/`.
- `yampdf-engine` — native engine manager (`status|ensure|pin`).
- `libyampdf.so` + `include/yampdf.h` — the Rust core C ABI for native
  consumers (TS binding: `YAMPDF_NATIVE` or repo build path).
- `core/contract/job.schema.json` — the neutral contract of record.
- `bindings/ts/dist` — Node >=18 ESM/CommonJS entrypoints and declarations,
  with a package-local worker link to the TAR's native `yampdf-worker`.
- `bindings/{python,php}` — thin adapters over the native worker.
- `bindings/{go,dotnet,java}` — worker SDK source distributions. Their
  release versions come from `releases/state.json` and appear in the generated
  compatibility manifest. Release Engine creates internal Git tags `go/v…`,
  `dotnet/v…` and `java/v…`. A certified Go module release also uses
  `product/yampdf/bindings/go/v<version>` so Go can resolve the module from this
  monorepo. The [distribution guide](distribution.md) explains the registry
  candidate and approval procedure. Java's source
  POM remains `0.1.0-SNAPSHOT`, while the archive-local JAR manifest uses its
  ledger version. The archive builds that JAR with the pinned toolbox and
  includes Jackson Core's license and notice.
- `runtime/dart-sass/src/{dart,sass.snapshot,LICENSE}` — pinned Dart Sass
  runtime and its MIT license; its Linux x64 glibc archive and member pins
  are projected from the Rust-owned `core/toolchain/dart-sass.json` and the
  complete manifest is included in the inventory. Only the Linux x64 glibc
  runtime is bundled in this slim archive today.
- `native-core.cdx.json` — CycloneDX inventory of the C ABI library's locked
  Cargo build graph. Its subject is the SHA-256 of `libyampdf.so`.
  It covers Cargo normal and build dependencies for the binary's target.
- `LICENSE` (BSD-3-Clause), `THIRD-PARTY.md`, `SHA256SUMS`, `README.md`.
  The archive also carries the JPEG encoder's MIT, Apache and IJG notices and
  the JPEG decoder's MIT and Apache notices. Their inventory uses locked
  Cargo metadata.

`bun run smoke` extracts the TAR outside the repository. It verifies checksums,
`ENGINE_UNAVAILABLE` without an approved engine, and render and inspect with
an explicitly approved engine. It also checks the built declarations and runs
both Node 18 entrypoints against the extracted worker and Sass runtime, with
an empty consumer `PATH`. Use the Node version from `.github/.node-version` or
set `YAMPDF_NODE_RUNTIME` to its absolute executable path.

## Build the C and C++ SDK

Run `bun run package -- --native-sdk` from a committed Linux x64 glibc
checkout. It builds `dist/yampdf-native-sdk-linux-x64-glibc-<core-version>.tar.gz`
for both languages. The core component version is recorded in
`core/contract/compatibility.json`; `native-sdk.json` records the core version,
ABI, target, source commit and tree. The archive contains the library, C
header, CMake files, engine helper, contract and runtime pins, licenses, locked
native dependency notices and SBOM. The browser and Sass runtime are obtained
through the managed cache when needed. The default `bun run package` builds the
aggregate SDK for its existing consumers.

After extracting the TAR, run `sha256sum --check SHA256SUMS` from the extracted
directory. Use the private consumer command below to check both language
builds, the shipped engine helper and the exact runtime pins.

## C and C++ installation

Extract the Linux x64 glibc SDK, then point CMake at that directory with
`cmake -S . -B build -DCMAKE_PREFIX_PATH=/path/to/extracted-sdk`.
Both languages include `<yampdf.h>` and link to the same core:

```cmake
find_package(YamPdf CONFIG REQUIRED)
target_link_libraries(my_target PRIVATE YamPdf::YamPdf)
```

For a numeric core version, pass that version and `EXACT` to `find_package`.
Version constraints refer to the core component version in the archive's
compatibility manifest. Select prerelease SDKs by their extracted directory.

### Run the CMake example

Put the extracted SDK in `sdk/` and copy
[the example CMakeLists.txt](../product/yampdf/core/tests/fixtures/native-sdk/CMakeLists.txt)
and [render.c](../product/yampdf/core/tests/fixtures/native-sdk/render.c) into
`example/` alongside it. Use the core component version from
`sdk/core/contract/compatibility.json` for `CORE_VERSION`.

```bash
./sdk/yampdf-engine ensure managed
cmake -S example -B build-c -DCMAKE_PREFIX_PATH="$PWD/sdk" \
  -DYAMPDF_CONSUMER_LANGUAGE=C -DYAMPDF_EXPECTED_CORE_VERSION="$CORE_VERSION"
cmake --build build-c
./build-c/render "$CORE_VERSION"
```

For C++11, use `build-cpp` and set `YAMPDF_CONSUMER_LANGUAGE=CXX`. Run each
example from the directory where you want `render.pdf` and `repeat.pdf`.
The engine manager prepares the pinned browser in the per-user cache. After
that succeeds, add `YAMPDF_OFFLINE=1` when running the example to exercise the
verified cache without network access.

### Maintainer qualification

`bun run smoke` tests the archived CMake SDK with the project toolbox and
the verified pinned browser from the engine fetch script. The checker copies the installed
CMake configuration, shared library and header into an independent temporary
prefix. It rejects a mismatched version, then builds separate C99 and C++11
consumers with networking disabled during configuration, compilation and
execution. Each consumer first checks the empty-cache diagnostic, then runs
from the same installation with an explicit browser and with automatic
discovery of the verified read-only user cache. Each invocation uses a fresh
container. Both renders verify the ABI version, error diagnostics, A5 render
and repeat output using qpdf and Poppler. The receipt records the absence of
scoped browser processes after container exit. The runtime proof uses Docker
isolation and covers the project toolbox environment.

```bash
bun tools/scripts/package/native-sdk-consumer.script.ts \
  --package=/path/to/extracted-sdk \
  --engine=/path/to/verified/chrome-headless-shell \
  --output=/path/to/native-sdk-proof.json
```

This private proof records the library, header and SBOM digests and verifies
that the SBOM identifies the library that the consumers load. Public
distribution also requires installation from the actual public channel and
independent qualification on each advertised target. Developers using the
archive link the C ABI with their own compiler.

## Slim vs full

- **slim (ships now)**: no HTML runtime bundled. With the current worker on
  managed targets, an installed consumer's first valid HTML render provisions
  the exact verified browser in its private user cache. An explicit approved
  `YAMPDF_ENGINE` remains optional and is the fallback without a managed pin.
  Source checkouts and explicit legacy layouts keep their pinned default; use
  the pinned fetch script to prepare those caches.
  Pure PDF operations use the native core, including compose imposition.
  The archive keeps its checksum-verified Linux x64 glibc Dart Sass runtime;
  other supported consumer targets provision only their matching verified
  Dart Sass archive on first SCSS/Sass use. Plain CSS needs no Sass runtime.
  `enginePolicy: offline` or `YAMPDF_OFFLINE=1` requires a verified cache,
  package runtime or explicit compiler override. Docker is needed to build the
  archive and is absent from the consumer path.
- **full (deferred)**: bundling chrome-headless-shell requires reviewing the
  Chrome for Testing redistribution terms (product doc: "Do not claim Chrome
  for Testing can be redistributed without reviewing the applicable license
  and terms"). Until that review is done and recorded, no full TAR is built
  and no redistribution is claimed. The honest failure without an engine is
  `ENGINE_UNAVAILABLE`.

## Platforms

- **Linux x64 glibc**: built and smoke-tested on this machine (WSL2 Debian
  bookworm family). The native binaries target the build host's platform.
- **Linux ARM64 glibc**: the [native runner](https://github.com/CartagoGit/yampdf/actions/runs/48893049441) installed the
  same npm SDK as Linux x64 and selected its ARM64 worker. Chromium
  158.0.8127.107 rendered a local HTML document in offline mode and released
  its processes. The [support matrix](planning/support-matrix.json) records
  both worker digests and the exact hosted revision.
- **macOS ARM64**: the [native runner](https://github.com/CartagoGit/yampdf/actions/runs/48896968243/job/150377889043)
  installed the same npm SDK and selected its Apple Silicon worker. The
  managed browser rendered an offline document with its sandbox enabled.
- **macOS Intel**: the [native runner](https://github.com/CartagoGit/yampdf/actions/runs/48900666357/job/150390572670)
  selected its x64 worker from the same development SDK used on Apple Silicon
  and Linux ARM64. The managed browser rendered offline with its sandbox enabled.
- **Windows x64**: the native runner exercises offline merge, save, inspect,
  split and compose from source. The support matrix links the exact job results.

## Layout resolution

1. `YAMPDF_HOME` (explicit install dir containing the `core/` marker).
2. `CARGO_MANIFEST_DIR` / cwd walk-up to the repo root (native binaries).
An explicit `YAMPDF_ENGINE` or `YAMPDF_CHROME` is operator-approved. Otherwise,
the current worker verifies its managed cache and may provision the exact pin
for a valid installed HTML render. Source/explicit legacy layouts retain their
pinned cache. Managed activation verifies the archive, activation record and
actual executable digest; copying a binary into a cache does not activate it.
Offline or pinned rendering with a cold cache returns `ENGINE_UNAVAILABLE`.
No engine is guessed from `PATH`.

The worker resolves the packaged Sass runtime beside its executable when
called from an external project. Direct native clients can point
`YAMPDF_HOME` at the extracted SDK.

Lazily provisioned Sass lives in the user's platform cache, independent of the
package directory: XDG cache or `~/.cache` on Linux, `~/Library/Caches` on
macOS, and `LOCALAPPDATA` on Windows. The cache key includes the Sass release
and exact OS/architecture/libc target. The checked-in core manifest remains
the source of all archive and member pins. Unix caches owned by the current
user are tightened to mode `0700`; unsafe ownership or lock symlinks are
refused. On Windows, ACL entries are not inspected and the cache relies on the
inherited per-user ACL under `LOCALAPPDATA`.

## Release notes

A promotion to `main` creates annotated project and component tags and their
linked GitHub Releases. Notes use the changelog sections from the tagged Git
revision. For historical tags without a component entry, the generator can
use the exact component history and link the associated project changelog.

`bun run release reconcile --json` previews the work for tags already on
origin. `bun run release reconcile --apply` creates missing GitHub Releases
and fills empty notes while preserving existing tag objects and written notes.
The [project policy](delendai/PROJECT-POLICY.md#2-releases-always-no-exceptions) defines the certified worker assets and npm tarball attached to their corresponding GitHub Releases.

## Registry publication

Use the [distribution guide](distribution.md) for registry status, exact candidate
archives, consumer checks, and publication steps. The [release ledger](../releases/state.json)
records verified registry publications. The public npm SDK uses the approved
Trusted Publishing workflow. Each additional registry follows the authorization
requirements in the [project policy](delendai/PROJECT-POLICY.md).

### Record an ordinary npm consumer

After the public consumer runner writes its successful npm receipt, bind that
proof to the exact certified publication in the release ledger:

```sh
bun tools/scripts/release/engine/record-npm.script.ts PROJECT_TAG TS_TAG WORKFLOW_RUN WORKFLOW_ATTEMPT --consumer-proof=CHECKPOINT_JSON
```

The recorder checks the public tarball, its worker manifest, the tagged
browser pin and the exact tagged proof producer. It verifies both the connected cold render and the disconnected
warm render, then records the canonical JSON hash of the first accepted proof.
Downloads uses that recorded evidence for the matching public version.

### Optional signing archive

`bun run package:signing` builds the standard Linux x64 slim archive and a
separate `yampdf-linux-x64-<version>-slim-signing.tar.gz` archive. The
second archive replaces the worker with a feature-enabled build and
contains its additional Rust dependency notices. Its platform requires
OpenSSL 3 shared libraries.

Building the signing worker requires `pkg-config` and OpenSSL 3 development
headers. The shared toolbox pins `libssl-dev` and `libssl3` to the same
Debian Bookworm runtime revision at build time and checks the OpenSSL major
version. On a Linux x64 glibc development host, use the same toolchain
for packaging and verification.

```sh
bun run toolbox build
YAMPDF_TOOLCHAIN=toolbox bun run package:signing
YAMPDF_TOOLCHAIN=toolbox bun run smoke:signing
```

The smoke test uses the compiler cache from the build. Keep the same
`CARGO_TARGET_DIR` and toolbox image for both commands. The test container
runs offline and mounts only the installed worker from the unpacked archive
as a read-only file. It receives no operator signing configuration.

Consumers need only the shared libraries. The standard worker keeps signing
disabled.

Signature verification uses the feature-enabled worker's installed
capabilities. Signing becomes available when the operator sets
`YAMPDF_SIGNER_CONFIG` to an owner-only local configuration before worker
startup. The archive supplies neither signer identities nor a starter
configuration. The native worker uses authorized local aliases when
receiving a signing job.

`bun run smoke:signing` extracts both packages outside the checkout, checks
their digests and availability, and runs certification and approval
checks with temporary, synthetic signer identities.
