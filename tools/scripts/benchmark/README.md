# Offline benchmark smoke profile

This slice runs reproducible file-backed and memory-input PDF merge comparisons: the exact locally rehearsed YamPdf Python wheel and matching v0.22.0 Linux x64 glibc worker against the pypdf version pinned in the single toolbox. It creates ten small, deterministic, one-page PDFs; records three seeded pairs of fresh child invocations; limits each invocation to one CPU, 256 MiB memory, 64 processes, a 32 MiB temporary filesystem and no network; then checks each output independently with qpdf.

The selected `--workload` is `merge-10-ordered-file` by default or `merge-10-ordered-memory`; both use the same ten input PDFs and independent semantics, with transfer mode declared by the canonical contract. The qpdf oracle resolves page object references and verifies page count, ordered unique media boxes and ordered text markers in decoded content streams. Raw invocation, qpdf and summary receipts are retained under `.cache/yampdf/benchmarks/`. The report records whole-container CPU and peak memory only when the container cgroup exposes them; unavailable values remain null. Filesystem cache state is not controlled, and scratch high-water is not measured.

Run from the repository root with the exact staged rehearsal artifacts and adjacent provenance files:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke \
  --wheel=/path/to/yampdf-0.11.2-py3-none-any.whl \
  --wheel-receipt=/path/to/receipt.json \
  --worker=/path/to/yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/worker-assets.json
```

Add `--workload=merge-10-ordered-memory` to run the matched in-memory API pair. The YamPdf wheel must be listed in its receipt and share the worker manifest revision. The runner checks both SHA-256 values, release/version identity, the toolbox image digest, and the pypdf source pin before measuring. It never downloads packages or uses registry credentials.

The comparison implements the documented pypdf `PdfWriter.append` and `write` merge API. The toolbox pin is pypdf 7.3.1, with its official PyPI release identity and wheel hash recorded in `docker/toolbox/Dockerfile`. See the [official pypdf merging guide](https://pypdf.readthedocs.io/en/latest/user/merging-pdfs.html), [pypdf 7.3.1 release page](https://pypi.org/project/pypdf/7.3.1/), and [qpdf command-line manual](https://github.com/qpdf/qpdf/blob/main/manual/cli.rst).

This is scoped operation evidence, not a speed claim. Rendering is blocked by missing installed comparator packages: the toolbox and workspace currently lack Playwright, pdf-lib, and WeasyPrint. The pinned headless-shell exists locally at SHA-256 `b47c4d3973e01c41a2cd72b36e44c9140c364fa44739e6cc59faea3c3e769614`, but it does not supply a second HTML-to-PDF API. No comparator package was installed or dependency changed in this slice. Visual/raster comparison, links/forms, large workloads and other language SDKs also remain unimplemented.
