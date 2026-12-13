# Benchmark contract and workload baseline

The workload contract defines deterministic recipes and the evidence required
for comparisons. The runner will produce measured results from those recipes.

## Workload identity

[`workloads.registry.ts`](../../libs/benchmark-contract/workloads.registry.ts)
is the versioned workload baseline. Each entry references an operation in the
[YamPdf capability catalog](../../product/yampdf/core/contract/capability.registry.json).
A workload revision pins its generator, seed, record count, page dimensions,
distributions, operation settings and layout requirements. `recipeSha256`
identifies this recipe. The runner records a separate `inputManifestSha256`
over the materialized input bytes and shared semantic configuration.

The `yampdf-synthetic-v1` generator derives each record from its seed and index.
Records describe such properties as language, reading direction, assets, page
boxes, rotations, annotations, source identity and selection order. The
[four-record fixture](../../fixtures/benchmarks/synthetic-records-v1.json)
verifies deterministic generation. A change to the recipe or its semantics
requires a workload revision and a new recipe digest.

`expectedOutputPages` records a known output page count for deterministic
cases. Variable render layouts use `null` until materialization and independent
output validation establish the count.

## Workloads

- HTML invoices, labels and reports cover accessible reading order, Arabic
  right-to-left text, fonts, SVG and raster assets, page breaks and advanced CSS.
- Memory and file-backed merging share a corpus for each of the 10, 1,000 and
  150,000 distinct-input scales. A repeated-source control also runs in both
  modes. Records describe page boxes, rotations, links, forms and source identity.
- Split, select, arrange, inspect and compose recipes define ranges, ordering,
  page structure and placement. Signing and verification use synthetic
  identities and explicit test trust anchors.
- A file-backed repeat recipe produces 400,000 pages from one source.

Storage mode and workload scale are independent. Measurement profiles define
input generation, cold first output, batch, warm end-to-end, concurrency and
lazy viewing as distinct intervals.

The existing [160,000-input Rust profile](../../product/yampdf/core/tests/bulk_merge_benchmark_spec.rs)
provides a deterministic fixture and resource baseline for the native merge
implementation. Its timings describe that Rust test profile.

## Comparing observations

Each pair shares the workload revision, recipe and materialized-input digests,
observable semantics, measurement profile, host profile and resource limits.
Each observation records its library, package, runtime and renderer versions.
This allows different rendering stacks to run under the same comparison rules.

Correctness evidence describes required behavior, intentional differences and
visual tolerance. The result retains differences in font fallback, PDF dialect,
compression and metadata. A `full` or `partial` result enters timing comparisons
when independent validation confirms the shared semantics and records an output
manifest digest. A partial result also records which capabilities it omits.
Unsupported, not-run, missing, failed, timed-out and invalid outcomes remain
visible in the report outside the timing comparison.

Synthetic report fixtures carry `evidenceKind: synthetic-fixture`. Measured
observations carry the run identity, adapter provenance, outcome and raw elapsed
samples from a monotonic clock. The process-tree peak is `null` when the host
cannot measure it.

## Runner integration

The runner verifies comparator versions, official APIs, licenses and platform
eligibility before installing the selected packages. It records prerequisites,
commands and installation footprints, materializes the HTML, PDFs, fonts and
assets, then records exact input and output manifests. Independent oracles
verify the output semantics before a comparison uses the timings. Each run
retains its raw samples and failures alongside the results.
