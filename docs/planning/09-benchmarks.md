# Benchmark workloads and evidence

The [workload registry](../../libs/benchmark-contract/workload.registry.ts) defines the version, operation, input shape, measurement boundary and expected output of each comparison. The [core capability registry](../../product/yampdf/core/contract/capability.registry.json) owns the operation names. The [synthetic HTML templates](../../fixtures/benchmarks/render-documents.json) provide deterministic inputs for each documented seed and source index.

The corpus covers invoices, compact labels, paged reports, RTL and multilingual text, and embedded SVG and raster media. Its HTML uses the shared local font fixture. PDF-operation workloads declare geometry, page order, links, forms and signature requirements for the fixture builder. Merge workloads distinguish 10, 1,000 and 150,000 distinct inputs from repeated input controls. The 400,000-page case measures generation separately from viewing the last page. A stress profile is eligible only when its input count and verified output match the workload.

Before measurement, the runner materializes inputs, verifies their structure and records an exact input manifest digest. A corpus recipe digest alone does not certify the input PDF files. Signature fixtures use synthetic test identities. The admitted environment records the CPU, architecture, memory, sandbox resource policy and toolbox image. Keep distinct process-start, warm-session, batch and visible-page measurements separate. Each comparison also needs matching semantics, transport and concurrency.

The evidence model records the exact package version and digest, runtime, engine and whether the package was publicly released. Successful timings require verified output and an independent oracle receipt. Failed attempts stay in the sample denominator. The result states distinguish unsupported operations, unexecuted cases, deadline failures, failed execution and incorrect output. Unavailable CPU, process-tree memory or scratch measurements use null. Keep capability notes and performance evidence separate.

This contract contains no measured speed or support claims. The runner, offline toolchain, retained result feed and Benchmarks Studio consume this contract in separate slices.

## Find optimization opportunities

Download and extract the `benchmark-evidence` artifact from a verified benchmark run. From the repository root, run

```sh
YAMPDF_BENCHMARK_ARTIFACT=/absolute/path/to/extracted/artifact bun run benchmarks -- --gaps
```

The JSON report lists current comparable workloads where a YamPdf median exceeds its counterpart. Each metric uses only matching pair IDs with finite readings on both sides. The gap is the absolute excess in milliseconds or bytes, including when the other median is zero. Use the sample count, package versions, sources, limitations and linked summary path to investigate each difference. A gap alone does not establish a regression or its cause. Check the comparable and excluded counts before interpreting an empty list.
