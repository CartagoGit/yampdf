# Offline benchmark smoke profile

This slice runs one reproducible file-backed PDF merge comparison: the exact locally rehearsed YamPdf Python wheel and matching v0.22.0 Linux x64 glibc worker against the pypdf version pinned in the single toolbox. It creates ten small, deterministic, one-page PDFs; records three seeded pairs of fresh child invocations; limits each invocation to one CPU, 256 MiB memory, 64 processes, a 32 MiB temporary filesystem and no network; then checks each output independently with qpdf.

The qpdf oracle resolves page object references and verifies page count, ordered unique media boxes and ordered text markers in decoded content streams. Raw invocation, qpdf and summary receipts are retained under `.cache/yampdf/benchmarks/`. The report records whole-container CPU and peak memory only when the container cgroup exposes them; unavailable values remain null. Filesystem cache state is not controlled, and scratch high-water is not measured.

Run from the repository root with the exact staged rehearsal artifacts and adjacent provenance files:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke \
  --wheel=/path/to/yampdf-0.11.2-py3-none-any.whl \
  --wheel-receipt=/path/to/receipt.json \
  --worker=/path/to/yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/worker-assets.json
```

The YamPdf wheel must be listed in its receipt and share the worker manifest revision. The runner checks both SHA-256 values, release/version identity, the toolbox image digest, and the pypdf source pin before measuring. It never downloads packages or uses registry credentials.

The comparison implements the documented pypdf `PdfWriter.append` and `write` merge API. The toolbox pin is pypdf 7.3.1, with its official PyPI release identity and wheel hash recorded in `docker/toolbox/Dockerfile`. See the [official pypdf merging guide](https://pypdf.readthedocs.io/en/latest/user/merging-pdfs.html), [pypdf 7.3.1 release page](https://pypi.org/project/pypdf/7.3.1/), and [qpdf command-line manual](https://github.com/qpdf/qpdf/blob/main/manual/cli.rst).

This is scoped operation evidence, not a speed claim. HTML rendering, visual/raster comparison, links/forms, memory-input merge, larger workloads and other language SDKs remain unimplemented here.
