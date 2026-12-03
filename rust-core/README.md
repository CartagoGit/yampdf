# YamPdf core (Rust) — roadmap S10 vertical slice

The committed production architecture: **one core compiled once per platform**,
thin per-language adapters over the **C ABI** (`include/yampdf.h`). This crate
is the real Rust core — not a stub: it validates the neutral contract v0,
drives the pinned chrome-headless-shell over CDP with the proven S1 lifecycle
waits, and returns real PDF bytes. Parity with the provisional TS oracle is
tested on the same neutral fixtures (`bun tools/scripts/rust/parity.script.ts`).

## Layout (policy §3.1 — Rust format `{name}_{type}.rs`)

```
rust-core/
  Cargo.toml
  include/yampdf.h        # universal C ABI header (adapters consume this)
  src/
    lib.rs                # crate root + safe render_json API
    job_contract.rs       # neutral contract v0 validation (mirror of TS)
    errors_constant.rs    # 13 stable error codes + diagnostics JSON
    engine_service.rs     # pinned-engine discovery (never PATH, never download)
    render_service.rs     # CDP session: spawn, lifecycle waits, printToPDF, cleanup
    capi_service.rs       # extern "C" boundary: ownership, panic containment
  tests/parity_spec.rs    # real renders, stable codes, zero orphans
```

## Build & evidence

```sh
cargo build --release                 # cdylib + staticlib + rlib
cargo test --release -- --test-threads=1
bun tools/scripts/rust/build.script.ts   # TS wrapper (tools convention)
bun tools/scripts/rust/parity.script.ts  # full parity gate vs the TS oracle
```

Measured (Linux x64, pinned engine 158.0.8127.107, label 100×50 mm):
dimension delta vs TS oracle **0.000 mm** (qpdf-measured), Rust FFI cold
~180 ms / warm ~160 ms per one-session-per-job call, TS oracle ~169 ms.
Report: `.cache/yampdf/bench/rust-parity.json`. Session-reuse/batch economics
are S11 work — these numbers are evidence, not promises.

## Scope of this slice (honest limits)

- `render`, single-document `renderBatch`, `repeat{count}` source render.
  N-up concatenation stays on the proven qpdf backend (no browser per item) —
  adapters compose it exactly like the TS oracle does.
- `repeat{data,template}`: the host callback runs in the host SDK and never
  crosses the ABI (contract rule); the host expands it to individual renders.
- `compose`/`merge`/`split`/`inspect`: stay on the proven PDF backend in S10;
  porting them is S11+ work with their own parity evidence.
- `scss`/`sass` styles: compiled by the host adapter (Dart Sass toolbox)
  before reaching the core; the core accepts `css` and fails COMPILE_FAILED
  otherwise — never hand-interpreted CSS.
- Linux x64 only, measured. macOS/Windows are unverified (no claims).

## Dependencies (THIRD-PARTY)

serde/serde_json (MIT/Apache-2.0), tungstenite (MIT/Apache-2.0),
base64 (MIT/Apache-2.0). All permissive; inventory updated at packaging.