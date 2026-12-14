# Offline benchmark smoke profile

This slice runs reproducible file-backed and memory-input PDF merge comparisons: the locally staged YamPdf Python wheel and matching Linux x64 glibc worker named by their adjacent receipts against the pypdf version pinned in the single toolbox. It creates ten small, deterministic, one-page PDFs; records three seeded pairs of fresh child invocations; limits each invocation to one CPU, 256 MiB memory, 64 processes, a 32 MiB temporary filesystem and no network; then checks each output independently with qpdf.

The selected `--workload` is `merge-10-ordered-file` by default or `merge-10-ordered-memory`; both use the same ten input PDFs and independent semantics, with transfer mode declared by the canonical contract. The qpdf oracle resolves page object references and verifies page count, ordered unique media boxes and ordered text markers in decoded content streams. Raw invocation, qpdf and summary receipts are retained under `.cache/yampdf/benchmarks/`. The report records whole-container CPU and peak memory only when the container cgroup exposes them; unavailable values remain null. Filesystem cache state is not controlled, and scratch high-water is not measured.

Run from the repository root with the exact staged rehearsal artifacts and adjacent provenance files:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke \
  --wheel=/path/to/<wheel-file-listed-in-receipt>.whl \
  --wheel-receipt=/path/to/receipt.json \
  --worker=/path/to/yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/worker-assets.json
```

Add `--workload=merge-10-ordered-memory` to run the matched in-memory API pair. The YamPdf wheel must be listed in its receipt and share the worker manifest revision. The runner verifies both supplied SHA-256 values and the matching YamPdf release identity, reads the pypdf pins from the canonical Dockerfile, and records the resolved toolbox image ID with its pinned build inputs and observed runtime versions before measuring. It never downloads packages or uses registry credentials.

The comparison implements the documented pypdf `PdfWriter.append` and `write` merge API. The toolbox's canonical pypdf version, wheel URL and SHA-256 are read from `docker/toolbox/Dockerfile`; the resolved image ID, repository metadata, Dockerfile digest, pinned base image and observed runtime versions are recorded for each run. See the [official pypdf merging guide](https://pypdf.readthedocs.io/en/latest/user/merging-pdfs.html), [official pypdf release page](https://pypi.org/project/pypdf/), and [qpdf command-line manual](https://github.com/qpdf/qpdf/blob/main/manual/cli.rst).

This is scoped operation evidence, not a speed claim. The separate render smoke is documented below; links/forms, large workloads, other render documents and other language SDKs remain unimplemented.

## Public JavaScript memory-merge pair

Use the same `merge-10-ordered-memory` workload and resource policy to measure the public YamPdf npm package against `pdf-lib`:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke --language=javascript --workload=merge-10-ordered-memory \
  --npm-tarball=/path/to/yampdf-0.11.5.tgz \
  --npm-package-archives=/path/to/verified-npm-archives \
  --worker=/path/to/yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/worker-assets.json
```

The YamPdf tarball must match its public npm SHA-256/SHA-512 receipt in `releases/state.json`; the worker must match that package's embedded manifest. The exact `pdf-lib` package closure is pinned in `npm-packages.registry.json`, with each archive checked against registry SHA-512 SRI and SHA-256 before offline installation. Both packages run from the same pinned Node/npm/qpdf toolbox with network disabled. The comparator follows the official [`PDFDocument.load`, `copyPages`, `addPage`, and `save` API](https://pdf-lib.js.org/docs/api/classes/pdfdocument). This measures only cold in-memory PDF merging; HTML/Playwright rendering, browser startup and broader JavaScript coverage remain unmeasured.

## Offline HTML rendering pair

`--workload=render-invoice` measures YamPdf's public Python `render_job` entrypoint against the WeasyPrint version recorded in the wheel lock, using its documented `HTML(...).write_pdf(..., stylesheets=[CSS(...)])` API. Both receive the same canonical HTML/CSS manifest. The runner requires `--engine` to name an executable under an extracted Chrome-for-Testing directory with its verified adjacent `engine.lock.json`; the same managed-engine verifier used by Preview checks the path and archive receipt against `product/yampdf/core/toolchain/chrome-headless-shell.json`, then the runner records the executable digest. It requires `--weasyprint-wheelhouse` to contain every exact CPython 3.11 Linux x64 wheel in `weasyprint-wheels.registry.json`, and verifies each hash before an offline installation. It stages the comparator into the same toolbox and checks its installed version. Engine admission calls `verifyPinnedPreviewTestBrowser`, the same managed pin and archive receipt proof used by Preview; it rejects explicit `YAMPDF_ENGINE` or `YAMPDF_CHROME` overrides. When the verified managed engine belongs to another checkout, set `YAMPDF_HOME` to that project root so the shared engine manager resolves the matching cache.

Example, using already staged artifacts and a verified engine cache:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke --workload=render-invoice \
  --wheel=/path/to/yampdf-wheel-listed-in-receipt.whl \
  --wheel-receipt=/path/to/python-receipt.json \
  --worker=/path/to/yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/worker-assets.json \
  --engine=/path/to/engine/chrome-headless-shell-linux64/chrome-headless-shell \
  --weasyprint-wheelhouse=/path/to/verified-weasyprint-wheelhouse
```

Each participant runs in three seeded cold pairs with network disabled and a 768 MiB memory/swap limit, one CPU, 256 PIDs and 128 MiB temporary filesystem. qpdf validates the PDF and page geometry; Poppler text extraction checks every deterministic source text node. Before rasterization, each qpdf geometry/text receipt must confirm the workload page count, and `pdfinfo` independently confirms the full PDF page count; an extra page blocks the first-page raster comparison. The raster receipt identifies the toolbox image, observed Poppler version, and Pillow version plus the locked wheel SHA-256, and the helper fails closed if either runtime identity differs. Poppler renders the declared page at 96 dpi and Pillow computes the predeclared luminance thresholds from the workload contract. Every timed invocation, cleanup result, qpdf/text payload and pair raster result is retained in the run directory. Only outputs passing all per-output and pair oracles count as measured samples. This is one bounded invoice workload, not whole-tree performance or general HTML/CSS compatibility.

The comparator follows the [official WeasyPrint rendering API](https://doc.courtbouillon.org/weasyprint/stable/first_steps.html); its exact package closure and hashes are pinned in the adjacent lock. WeasyPrint is used only inside the isolated benchmark toolbox and is not included in YamPdf distributions.

## Warm installed-consumer session

The warm memory merge is a separate workload from the cold smoke pair:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke --workload=merge-10-ordered-memory-warm \
  --wheel=/path/to/yampdf-wheel-listed-in-receipt.whl \
  --wheel-receipt=/path/to/python-receipt.json \
  --worker=/path/to/yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/worker-assets.json
```

It runs three paired sessions per installed participant. Each fresh constrained session imports the package and decodes the same ten PDFs once, performs one untimed warm-up, then three timed merge operations in the same Python process. `perf_counter_ns` times each public API call plus output write; all warm-up and measured outputs are independently validated by qpdf before timed samples count. The report includes median, min/max spread, aggregate timed throughput, per-operation cgroup CPU deltas when available, and one process-tree memory high-water mark per whole session. Input decoding, import/startup, package staging, and qpdf validation are outside timed intervals. YamPdf's Python package and process are reused, but each `merge_bytes` call launches a fresh native worker, so worker startup remains inside each timed operation. This workload does not share samples or baselines with `merge-10-ordered-memory` (`cold-process`). Host filesystem cache state remains uncontrolled.
