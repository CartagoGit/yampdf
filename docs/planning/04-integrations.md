# 04 — Integrations and publishing

## Strategy
One repository and one contract version. **One Rust core compiled once per target OS/architecture/libc — never per language** (the architecture from day one, ADR-004/005; the crate lives at `product/yampdf/core/`). Adapters are thin consumers of the C ABI or the native worker binary and may require additional compilation only for their own ABI layer.

**Language- and version-agnostic by construction.** The universal transport is
the native worker binary: one short-lived process per call batch, framed JSON
on stdin/stdout, no server, no daemon, no port, no FFI requirement. Any runtime
that can spawn a process and pipe bytes can use YamPdf — the adapter's minimum
version is only its own syntax floor, never the engine's. Declared and tested
minimums (support-matrix.json): Python >=3.8 (stdlib only), PHP >=8.0
(proc_open argv array), Node >=18 / Bun (worker transport needs zero
dependencies; `tools/scripts/bindings/node-smoke.script.mjs` proves plain-Node
operation), Rust edition 2021 (the core itself). The optional bun:ffi native
client is an accelerator, never a requirement. The real cost is not only CPU: packaging, support, runtime compatibility, security and registry policies. Agnostic means an interoperable contract, not certified support for everything.

## Support tiers (owner commitment — do not over-promise)
- **Tier 1 — full official support**: TypeScript/JavaScript, PHP, Python, Rust (+ C ABI header and native TAR/ZIP distribution). Mandatory contract tests, install smokes and automated release dry-runs. These are the ecosystems we publish and maintain first (npm, Packagist, PyPI, crates.io — publication itself always owner-gated).
- **Tier 2 — progressive official support**: C/C++, Go, Java, .NET. Added as the native core stabilizes; each requires a maintainer, contract tests and install evidence before being announced.
- **Tier 3 — community integrations**: Ruby, Dart, Lua, Perl, Julia, Elixir, etc. We ship the public contract, neutral fixtures, C header and docs so anyone can build an adapter; we do not personally maintain these SDKs.
A language moves tier only with recorded evidence (installation → import → render → real PDF → cleanup), never because it compiles.

The Linux x64 slim archive includes the experimental Java SDK, compiled for
Java 17 in the pinned Eclipse Temurin JDK 21 toolbox. Its extracted-archive
smoke compiles an external Java consumer and verifies ordered merge and
inspection through the local worker. The SDK and its JSON dependency are
bundled as local JARs. Maven Central is a planned distribution channel.

| Ecosystem | Planned distribution | Candidate adapter / notes |
|---|---|---|
| JS/TS | npm; Bun, pnpm, Yarn consume npm | ESM/CJS if validated, private worker initially; Node-API optional, check Bun separately |
| PHP | Packagist/Composer | pure wrapper with safe proc_open or optional FFI; do not depend on dependency scripts or an own PHP extension |
| Python | PyPI | per-platform wheel with worker, or PyO3/maturin abi3 if it adds value; verify installation without a compiler |
| Rust | crates.io | direct API; separate native dependencies from runtime distribution |
| C / C++ | TAR/ZIP and later Conan/vcpkg | C ABI header, library, CMake example and documented ownership |
| C#/F#/VB.NET | NuGet | P/Invoke, native runtime assets per RID |
| Java/Kotlin/Scala | Maven Central | Local worker verified for Java on Linux x64; Kotlin, Scala and additional platforms require their own evidence |
| Go | Go Modules | worker or cgo; check cross-compilation |
| Ruby | RubyGems | FFI or per-platform gems |
| Dart | pub.dev | dart:ffi; desktop first |
| Swift/Obj-C | SwiftPM; CocoaPods if demand | C ABI, macOS first, iOS not promised |
| Elixir/Erlang | Hex | worker/Port or NIF with safe scheduler |
| Lua | LuaRocks | C module / FFI depending on runtime |
| Julia | General/JLL | ccall and binary distribution |
| R | CRAN | .Call; review download restrictions during tests/execution |
| Perl | CPAN | FFI |
| Haskell | Hackage | FFI |
| OCaml | opam | C stubs / ctypes |

Rows after JS/PHP/Python/Rust/C are an expansion guide, not committed implementations. For each new language require a maintainer, contract tests, installation, resources, limits, error/cancellation and release dry-run. Do not announce a platform just because it compiles.

## Packaging
Lightweight packages include the wrapper, platform selector and, if policies/size allow, the native core. Heavy components are downloaded with a configured policy or provided in a full package. No mandatory postinstall scripts, especially Composer. No unverified downloads; do not require a compiler when installing on officially supported targets. Offline availability after provisioning or full; clear error if the engine does not exist. Do not download anything on import. Allow an explicit approved engine path, do not execute any binary found on PATH.

Standalone distribution `yampdf-{target}-{version}.{tar.gz,zip}`: lib, include, optional private worker, optional development CLI, examples, license, third-party licenses, SBOM, checksums and signature/metadata. Slim without HTML runtime; full with a license-permitted runtime, redistributable fonts and declared dependencies. Separate source TAR. Package and names are proposals: check availability and permissions, signatures and limits of each registry. Do not claim Chrome for Testing can be redistributed without reviewing the applicable license and terms.

## Platforms
First spike Linux x64 glibc. Add macOS ARM64, Windows x64 and Linux ARM64 with real verified binaries. Linux musl/Alpine, macOS x64 and Windows ARM64 come later. Linux Docker does not prove Windows/macOS. Distinguish PDF core support from Chromium support and from the viewer. Shared hosting, serverless, mobile, web and edge require specific capabilities. Normal browser: print DOM or limited WASM PDF, not universal export of HTML to binary PDF.

## Automation and versioning
SemVer for the core and wrappers; ABI/protocol and engine have independent versions. A compatibility manifest declares which core supports which engines and platforms. Build artifacts once per target, reuse them in packages, sign and publish the same tested hashes. Release in phases: staging, final-package smoke, approval, publish, verify installation from the registry, reconcile partial failures (do not pretend to roll back immutable versions). Publishing credentials/identity per registry, OIDC when supported; PRs without secrets. Do not publish anything automatically while the prototype is being developed.
