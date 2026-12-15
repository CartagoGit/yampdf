# YamPdf core (Rust)

ONE Rust implementation, compiled once per platform. The architecture from
day one (ADR-004/005): this crate owns the neutral contract v0, the CDP
render session over the pinned headless engine, PDF operations (lopdf),
imposition, atomic save, real Sass styles and the framed worker transport.
Every language binding is a thin adapter over the C ABI or the worker
binary — there is no second implementation.

## Layout

Architectural domains — each folder owns one responsibility, with a `mod.rs`
barrel. Rust module identifiers cannot contain points (compiler constraint),
so the repo naming rule takes its Rust-pertinent format `{name}_{type}.rs`
(policy §3.1); `lib.rs`/`main.rs`/`mod.rs` are the resolver barrels, the same
role as `index.ts` in TypeScript.

```
core/
  Cargo.toml            crate manifest (cdylib + staticlib + rlib)
  contract/
    job.schema.json     neutral contract v0 (source of truth for shape)
  src/
    contract/           job_contract.rs (executable validation),
                        errors_constant.rs (13 stable codes)
    engine/             engine_service.rs (explicit resolution + layout),
                        engine_manager_service.rs (verified pinned provisioning)
    render/             render_service.rs (CDP session lifecycle),
                        planner_service.rs (execute: batch/repeat/compose)
    pdf/                pdf_service.rs (merge/split/inspect via lopdf),
                        compose_service.rs (imposition, Form XObjects)
    io/                 save_service.rs (atomic explicit save)
    styles/             styles_service.rs (css verbatim; scss/sass via Dart Sass)
    transport/          worker_service.rs (framed protocol v0)
    abi/                capi_service.rs (C boundary)
    bin/
      yampdf_worker/main.rs   universal worker binary (TS/Python/PHP spawn it)
      yampdf_engine/main.rs   engine manager CLI (status|ensure|pin)
    lib.rs              domain modules + stable public re-exports
  include/yampdf.h      C header for the ABI
  tests/                real-PDF specs (contract, pdf, planner)
```

Public paths are stable: `yampdf::job_contract`, `yampdf::pdf_service`,
`yampdf::planner_service`, … resolve through re-exports regardless of the
internal domain folders.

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

### PDF certification and approval signatures

The optional `pdf-signatures` Cargo feature enables native verification and
incremental signing with OpenSSL. `pdf_signer::sign_certification` certifies a
complete unsigned PDF without existing forms, and creates one blank approval
field. `pdf_signer::sign_predeclared_approval` signs that field for a different
authorized identity while preserving the original certification bytes. It
requires the expected predecessor SHA-256, the certifier fingerprint and
explicit trust anchors. The caller supplies both identities and their external
CMS callbacks and keeps private keys under its own custody.

The native API limits each signed revision to 256 MiB and reserves 4–64 KiB
for CMS. Certification leaves room for the later approval revision.
`SignedPdf::save` atomically publishes the verified result and uses the
regular save overwrite policy. Verification checks the exact signed ranges,
explicit certificate trust and the expected signer fingerprint.

### Large ordered file merges

Run `yampdf-worker` and write a newline-terminated `mergeFiles` request on stdin.
The worker reads ordered regular PDFs in the local filesystem, merges through the
file-backed native path, and returns a framed JSON object with the published
path. See the [neutral API contract](../../../docs/planning/03-api-contract.md#file-backed-pdf-merge)
for the request fields, overwrite policy and resource limits.

### In-memory PDF merges

Call `merge_bytes` with ordered byte slices to produce one PDF without
filesystem staging. The worker's binary `merge` form accepts ordered
`inputsBase64` within the neutral schema limits. Opt into the inspection frame
for final page geometry and into merge metrics for bounded work counters.
See the [neutral API contract](../../../docs/planning/03-api-contract.md#in-memory-pdf-merge)
for supported inputs and the graph accounting model.
