# YamPdf core (Rust)

ONE Rust implementation, compiled once per platform. The architecture from
day one (ADR-004/005): this crate owns the neutral contract v0, the CDP
render session over the pinned headless engine, PDF operations (lopdf),
imposition, atomic save, real Sass styles and the framed worker transport.
Every language binding is a thin adapter over the C ABI or the worker
binary — there is no second implementation.

## Layout

```
core/
  Cargo.toml            crate manifest (cdylib + staticlib + rlib)
  contract/
    job.schema.json     neutral contract v0 (source of truth for shape)
  src/
    job_contract.rs     executable contract validation (stable INVALID_INPUT)
    errors_constant.rs  13 stable error codes + diagnostics
    engine_service.rs   explicit engine resolution + package-home layout
    engine_manager_service.rs  verified pinned provisioning (sha256, lock,
                        safe unzip, atomic activation, status/ensure/pin CLI)
    render_service.rs   CDP session: spawn, lifecycle waits, target reuse,
                        guaranteed cleanup
    planner_service.rs  execute(): render/batch/repeat/compose, ONE recycled
                        session per job, concat through the PDF backend
    pdf_service.rs      merge/split/inspect via lopdf — pure in-process
    compose_service.rs  imposition: row-major shelf, Form XObjects, OVERFLOW
    save_service.rs     atomic explicit save (no overwrite by default)
    styles_service.rs   css verbatim; scss/sass via real Dart Sass (toolbox)
    worker_service.rs   framed protocol v0 (stdin JSON lines → frames)
    capi_service.rs     C ABI: yampdf_render_json / yampdf_free / yampdf_version
    lib.rs              safe Rust API (render_json → planner)
    bin/
      yampdf_worker.rs  universal worker binary (TS/Python/PHP spawn it)
      yampdf_engine.rs  engine manager CLI (status|ensure|pin)
  include/yampdf.h      C header for the ABI
  tests/                real-PDF specs (contract, pdf, planner)
```

Module naming follows policy §3.1: Rust cannot use dots in module names, so
the pertinent format is `{name}_{type}.rs`.

## Build & verify

```bash
cargo build --release                  # or: bun tools/scripts/rust/build.script.ts
cargo test --release -- --test-threads=1   # real renders; engine provisioned
bun tools/scripts/rust/fixtures.script.ts  # shared neutral fixtures, qpdf oracle
bun tools/scripts/rust/parity.script.ts    # C ABI render + recorded baselines
bun tools/scripts/rust/planner-parity.script.ts
bun tools/scripts/rust/pdf-parity.script.ts
bun tools/scripts/rust/engine-parity.script.ts
bun tools/scripts/rust/worker-parity.script.ts  # all Tier-1 bindings
```

The independent judge is **qpdf** (toolbox image), never another yampdf
path. Baseline geometry is qpdf-measured and recorded in the gates: the
pinned engine emits A4 as 210.227×297.011 mm and a 100×50 mm label as
100.161×50.123 mm — measured reality, not nominal sizes.

## Guarantees (tested)

- Invalid input → `INVALID_INPUT` before any engine launch.
- Missing file → `RESOURCE_MISSING`; unsupported style kind → `COMPILE_FAILED`
  (never a silent approximation; scss/sass compile through real Dart Sass).
- One engine session per job; recycled every `recycleEvery` renders (default
  250) to bound RSS; cleanup on success/error/timeout — zero orphan engines
  asserted by the suites.
- `renderBatch` concatenates through lopdf (no browser per item); mixed page
  sizes keep their source MediaBoxes.
- Engine provisioning: pinned version, SHA-256 verified, size-capped, safe
  unzip, O_EXCL lock, atomic activation; offline policy refuses honestly
  (`ENGINE_UNAVAILABLE`), tampered digests refuse (`ENGINE_VERSION_MISMATCH`).

Contract v0 may change before v1. Linux x64 measured; macOS/Windows
unverified (no native runners yet).
