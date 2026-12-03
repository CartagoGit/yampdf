# YamPdf contract of record (v0)

The provisional TypeScript core was **retired** (proposal r-6d636c78). The
production core is Rust: `rust-core/` — ONE implementation compiled once per
platform, consumed through the C ABI (`libyampdf.so`, `include/yampdf.h`) and
the framed-protocol worker binary (`yampdf-worker`). Every language binding is
a thin adapter over that native core; there is no second implementation.

This directory keeps only the **neutral contract of record**:

```
core/
  contract/
    job.schema.json   # versioned neutral job contract (shape source of truth)
```

The Rust mirror lives in `rust-core/src/job_contract.rs` (validated against
the same schema semantics) and `rust-core/src/errors_constant.rs` (the 13
stable error codes). Shared executable fixtures live in
`fixtures/contract/cases.json` and run against the native core with the
independent qpdf oracle:

```bash
bun tools/scripts/rust/fixtures.script.ts   # all cases, native render + qpdf
cargo test --release --manifest-path rust-core/Cargo.toml -- --test-threads=1
```

Parity gates (recorded baselines from the retired TS oracle + real qpdf):
`bun tools/scripts/rust/parity.script.ts`, `planner-parity.script.ts`,
`pdf-parity.script.ts`, `engine-parity.script.ts`, `worker-parity.script.ts`.

Contract v0 may change before v1. Naming follows `{name}.{type}.{ext}`
(policy §3.1); Rust modules use `{name}_{type}.rs`.
