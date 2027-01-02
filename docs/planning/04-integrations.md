# 04 — Integrations and publishing

## Choose an SDK

Start with [Install YamPdf](../../README.md#install-yampdf). The generated directory pairs each verified package with its registry and consumer guide. For example, Java users can follow the Maven Central link and Ruby users can install the gem from RubyGems. Use the guide for the selected language to check which operations it exposes.

Check the [support matrix](../../docs/planning/support-matrix.json) before choosing a runtime. It separates minimum versions from tested environments. A Java SDK installation does not certify every JVM language, and a Linux test only covers the tested target.

## Maintenance commitments

- **Tier 1** covers TypeScript/JavaScript, PHP, Python and Rust, including the C ABI header and native distribution. Require contract tests, installation checks and release rehearsals.
- **Tier 2** covers progressive support for C/C++, Go, Java and .NET. Require a maintainer and contract and installation evidence for each target.
- **Tier 3** covers community integrations built against the public contract and fixtures.

The published Ruby SDK has its own installation evidence. Publication alone does not assign a maintenance tier. A change of tier requires recorded installation, import, rendering, PDF inspection and cleanup.

## How integrations work

We build the Rust core once per operating system, CPU architecture and C library. A binding can use the native worker or call the C ABI. The worker exchanges framed jobs and results through standard input and output. It runs on demand without a listening port. The host resolves templates and passes the finished HTML and styles.

Keep installation instructions in the SDK guide. Document the first download, how to verify it and how to reuse the local cache offline. Test the engine and viewer separately from PDF operations that run without a browser.

## Publishing and support

The [distribution configuration](../../releases/distribution.json) defines publishers, release assets and candidate channels. A candidate channel can exist before a public package is available. The [release ledger](../../releases/state.json) tracks component versions independently. Use the package version when installing an SDK.

For each release, test the exact packaged bytes, publish through the authorized workflow, then install from the registry in a clean consumer. Record the runtime, verify a real PDF and confirm cleanup. If a channel fails, reconcile its receipt before retrying. Keep signing credentials outside pull requests.

## Possible future integrations

These are options for evaluation. Each needs a maintainer, contract tests, resource limits, cancellation and error handling, plus an installation test and release rehearsal.

| Ecosystem | Candidate channel | Approach to evaluate |
|---|---|---|
| Dart | pub.dev | dart:ffi, desktop first |
| Swift/Obj-C | SwiftPM, CocoaPods if demand | C ABI, macOS first, iOS not promised |
| Elixir/Erlang | Hex | worker/Port or NIF with safe scheduler |
| Lua | LuaRocks | C module / FFI depending on runtime |
| Julia | General/JLL | ccall and binary distribution |
| R | CRAN | .Call, review download restrictions during tests/execution |
| Perl | CPAN | FFI |
| Haskell | Hackage | FFI |
| OCaml | opam | C stubs / ctypes |
