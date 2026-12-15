# 02 — Architecture and lifecycle

## Logical diagram

```text
Application (TS / PHP / Python / others)
  -> functional API + optional builder
  -> normalization of types, paths, callbacks and resources in the SDK
  -> versioned job contract
  -> C ABI or private process transport
  -> Rust core / planner
       -> on-demand style compiler
       -> on-demand HTML renderer
       -> on-demand PDF processor
  -> binary result / diagnostics / explicit file
  -> shutdown and cleanup
```

The C ABI and the private transport are two possible boundaries, not two engines. Test first a private process distributed with the package: it reduces friction in PHP and isolates native failures. Do not expose it as a mandatory CLI. Measure its overhead against FFI and choose per environment; offer the C ABI for integrators. A private process is not a server or a resident service. If process execution and FFI are both prohibited, there is no support guarantee.

## HTML backend
Initial candidate: Chromium via CDP, `Page.printToPDF` with preferred CSS size and backgrounds enabled, stream reading if available. Evaluate Chrome Headless Shell for trusted content and a maintained/compatible Chromium distribution for other scenarios; do not select a definitive binary without verifying license, sandbox, patches, platforms and footprint. Google restricts Chrome for Testing and headless-shell to trusted content. Do not promise use with hostile HTML. Do not compile our own Blink/Skia or Chromium on every PR. Internal `Renderer` adapter with capabilities, version, initialize/render/close; do not expose CDP details in the public API.

Lifecycle: resolve version and platform once; start the browser with an isolated temporary profile; prepare resources; load content in an isolated origin; emulate print media; wait for fonts and images with a deadline; print; check dimensions/pages; close the process tree even on failure, timeout or cancellation. JS disabled or restricted by default; explicit execution mode. Do not use `--no-sandbox` as a default solution. Validate origins, limits and file access (see 05).

## Styles
CSS passed intact to the engine, except for an explicit minimal wrapper/document. SCSS/Sass via Dart Sass (embedded protocol or private binary). Less/Stylus/others via compilation plugins with a contract for input, path base, dependencies, CSS and diagnostics; their distribution comes later and may require their own runtime. Process stylesheets respecting order and origin; support imports, fonts and relative urls with a resource policy. Do not interpret CSS ourselves. Cache compilation only if the key includes content, dependencies, version and options. Do not share private results between users.

## PDF backend
Candidate qpdf (Apache-2.0 C++ library) for structural operations. Compare with Rust alternatives such as lopdf after correctness, maintenance, license, memory and robustness tests. For compose: reuse pages as PDF graphic objects, transformations, clipping, resources, coordinates and rotation; verify that links/forms/labels are preserved or warn what is lost. Do not assume qpdf alone solves imposition. Do not rasterize by default. Signature invalidation when a PDF is modified: document and warn. Encrypted or corrupt PDF: defined error if not supported.

## Batch planner
- RenderBatch: ordered list of independent documents, one runtime per job, reuse compilation and authorized resources; limit concurrent pages/contexts and memory.
- Repeat of identical PDF: duplicate pages/references without Chromium, when safe.
- Repeat with data: host callback generates HTML per item; group compatible sizes/styles; do not merge HTML in a way that changes CSS, counters or isolation. Optimize joint rendering only if tests prove equivalence.
- Merge, split, inspect and compose of existing PDF: do not start a browser or the Sass compiler.
- Do not scale labels by default. Compose rejects pieces that do not fit; rotation and scaling are explicit options. Mixed pages preserve source boxes when concatenating.
- Per-process concurrency limit and tests for simultaneous requests; do not create one browser per label. Do not promise zero memory or end-to-end streaming until measured.

## Repository layout

```text
product/yampdf/core/      # Rust crate, C header and neutral contract
product/yampdf/bindings/  # Language adapters
apps/preview/             # Local document authoring and inspection
apps/docs/                # Documentation website
apps/benchmarks/          # Verified performance comparisons
apps/downloads/           # Package distribution and download statistics
apps/external-mcp/        # Capability and SDK guide for external agents over stdio
apps/runner/              # Local TypeScript script runner
libs/app-shell/           # Shared web application components and styles
libs/benchmark-contract/  # Benchmark inputs and measured result models
libs/capabilities/        # Shared capability catalog projections
libs/native/              # Native toolchain and platform helpers
libs/package-downloads/   # Registry identity and download data services
fixtures/                 # Test inputs shared across consumers
tools/scripts/            # Build, package, release and validation commands
releases/                 # Component versions, compatibility and distribution
docs/                     # Planning, architecture decisions and proposals
.github/workflows/        # CI and release gates
```
The script runner calls the same TypeScript SDK and Rust worker as application code. Preview and the MCP guide share the capability catalog owned by the core and bindings. The [repository policy](../delendai/PROJECT-POLICY.md) defines application manifests, tests and dependency direction.

Avoid creating empty crates from anticipatory design: start with modules and extract when real boundaries exist. Cargo workspace once several crates exist. Do not duplicate functional logic in bindings.
