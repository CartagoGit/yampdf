# Offline benchmark smoke profile

This slice runs reproducible PDF operation comparisons through installed Python, JavaScript and PHP APIs in the same pinned toolbox. It uses ten small, deterministic, one-page PDFs and three seeded pairs of fresh child invocations. Each invocation gets one CPU, 256 MiB memory, 64 processes, a 32 MiB temporary filesystem and no network; qpdf checks each output independently.

The selected `--workload` is `merge-10-ordered-file` by default or `merge-10-ordered-memory`; both use the same ten input PDFs and independent semantics, with transfer mode declared by the canonical contract. The qpdf oracle resolves page object references and invoked Form XObjects, then verifies page count, ordered unique media boxes and ordered text markers. Raw invocation, qpdf and summary receipts are retained under `.cache/yampdf/benchmarks/`. The report records whole-container CPU and peak memory only when the container cgroup exposes them; unavailable values remain null. Filesystem cache state is not controlled, and scratch high-water is not measured.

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

Each comparison covers one pinned workload on a specific machine. The separate render, warm-session and native stress profiles below have different measurement boundaries.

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

## Public Java and PHP comparisons

The verified refresh uses the same registered cold memory workloads as JavaScript. Each workload gets a separate plan, three paired observations and an independent check of page count, geometry, order and text. Java uses PDFBox and PHP uses FPDI with FPDF. The runner stages each language's public artifacts once, then gives each workload a private output directory. Warm sessions and file-based merges use different measurement boundaries and are excluded.

```sh
bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=java --output=.cache/yampdf/benchmarks/java
bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=php --output=.cache/yampdf/benchmarks/php
```

## PHP cold memory-merge pair

Use the same `merge-10-ordered-memory` inputs to measure the certified PHP candidate against FPDI with its official FPDF writer:

```text
bun tools/scripts/benchmark/run.script.ts --profile=smoke --language=php --workload=merge-10-ordered-memory \
  --php-candidate-dir=/path/to/downloaded-candidate-artifact \
  --php-candidate-artifact-zip=/path/to/downloaded-workflow-artifact.zip \
  --php-candidate-run=49257115762 \
  --php-package-archives=/path/to/sha256-verified-composer-source-archives \
  --worker=/path/to/v0.23.0-yampdf-worker-linux-x64-glibc \
  --worker-manifest=/path/to/v0.23.0-worker-assets.json
```

The candidate directory must contain the receipt, provenance, SHA256SUMS and Composer archive downloaded from one successful GitHub `Registry candidate` run. The runner verifies the read-only run and artifact metadata with `gh`, checks the downloaded artifact ZIP digest, admission sidecars, candidate promotion provenance and exact candidate archive, then matches the Linux worker to that source revision and public `v0.23.0` release. The artifact remains an unpublished candidate; the measurement does not imply a Composer feed release. PHP runtime and Composer versions are observed inside the existing toolbox.

`php-packages.registry.json` pins Packagist-linked FPDI 2.6.11 and FPDF 1.9.0 source revisions and SHA-256 digests. The runner verifies and stages those archives with local Composer path repositories, scripts and plugins disabled, packagist disabled, and network off. FPDF declares `ext-gd`, absent from this toolbox; only Composer's GD platform check is bypassed for these image-free text fixtures. FPDF's image API is never called. This exception is included in each report.

YamPdf runs the candidate's in-memory `YamPdf\mergeBytes` API, which starts a fresh worker per operation. FPDI reads the same PDF byte strings with `StreamReader::createByString`, imports each page into an FPDF template and writes the result in memory. qpdf validates every output's page count, geometry, page order and text; its text oracle follows invoked Form XObjects created by FPDI. This compares fresh PHP processes and includes package loading and YamPdf worker startup in each participant helper's monotonic elapsed time; outer container wall time is retained separately and is not included in the comparison. It does not claim links, forms, annotations, signatures, encrypted documents, images, HTML rendering, or identical internal PDF structure. See the [official FPDI memory-source documentation](https://manuals.setasign.com/fpdi-manual/v2/the-fpdi-class/), [Packagist FPDI metadata](https://packagist.org/packages/setasign/fpdi), and [Packagist FPDF metadata](https://packagist.org/packages/setasign/fpdf).

## Offline HTML rendering pairs

The four gallery workloads read the English Preview template, paper dimensions, sample data and embedded images directly from the shared catalog. Both Python renderers receive the same resolved HTML/CSS manifest offline. The workload digest changes when an input changes.

| Workload | Preview document |
| --- | --- |
| `render-preview-invoice` | Invoice, portrait |
| `render-preview-certificate` | Certificate, landscape |
| `render-preview-event-ticket` | Event ticket, landscape |
| `render-preview-resume` | Résumé, portrait |

Select a gallery ID with `--workload` in the runner example below, or with `--render-workload` in the artifact refresh workflow. Verify the resulting directory with `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=/absolute/path/to/artifact`. Open it in Studio with `YAMPDF_BENCHMARK_ARTIFACT=/absolute/path/to/artifact bun run benchmarks`. The current verified comparison links back to the measured template. Each of the three cold pairs must pass page geometry, text and raster checks before its timings qualify for comparison.

The single-page render profiles exercise different layouts. Each profile uses its own generated HTML, CSS, text and geometry expectations.

| Workload | Fixture | Page |
| --- | --- | --- |
| `render-invoice` | Table with 12 invoice lines | A4 |
| `render-label` | Spanish shipping label with a two-column grid | 100 × 60 mm |
| `render-resume` | Synthetic Spanish CV with accents, dates, skills and contact information | A4 |
| `render-receipt` | Portuguese shop receipt with decimal prices and a total | 80 × 150 mm |
| `render-ticket` | French event ticket with a two-column seating grid | A5 landscape |
| `render-statement` | Bank statement with signed amounts and opening and closing balances | A4 |
| `render-media` | Embedded SVG, raster image and inventory grid | A4 |

The text check looks for every declared field in extracted text. It does not test reading order or guarantee acceptance by a recruiting system. A failed geometry check includes the expected and observed page boxes in points, with the same 0.5 pt limit for every document. A failed comparison never qualifies for the chart.

Both participants receive the same local regular and bold faces from `fixtures/styles/fonts.css`. With only the regular face, Chromium synthesized bold headings as Type 3 glyphs in the six single-page comparisons. Inspect the PDF with `pdffonts` when investigating output size. The document digest includes the CSS, so measurements from before this change use a different input identity. Compare like inputs and retain the page, text and raster checks. The fixture does not change font selection in consumer documents.

Render layout version 2 uses 16 px body lines, 20 px heading lines and 4 px grid spacing to avoid relying on each renderer’s default line metrics. Both receive the same CSS with geometric text precision. WeasyPrint shares one font configuration between CSS parsing and PDF output so the document can use the registered faces. Earlier receipts retain their original CSS and workload digest. They remain verifiable independently and cannot pair with layout version 2 observations. The operation version stays the same so Studio shows previous layouts in the history of the same workload. Page dimensions, expected text and all oracle thresholds stay unchanged.

Use the workload ID with `--workload` in the example below. The runner admits only single-page fixtures with a declared pixel tolerance.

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

Each participant runs in three seeded cold pairs with network disabled and a 768 MiB memory/swap limit, one CPU, 256 PIDs and 128 MiB temporary filesystem. qpdf validates the PDF and page geometry; Poppler text extraction checks every deterministic source text node. Before rasterization, each qpdf geometry/text receipt must confirm the workload page count, and `pdfinfo` independently confirms the full PDF page count; an extra page blocks the first-page raster comparison. The raster receipt identifies the toolbox image, observed Poppler version, and Pillow version plus the locked wheel SHA-256, and the helper fails closed if either runtime identity differs. Poppler renders the declared page at 96 dpi and Pillow computes the predeclared luminance thresholds from the workload contract. Each sample uses the participant helper's monotonic elapsed time (including in-process package startup and output generation); the outer container wall time remains in the raw attempt receipt for orchestration context. Median and sample min/max spread are reported. Every timed invocation, cleanup result, qpdf/text payload and pair raster result is retained in the run directory. Only outputs passing all per-output and pair oracles count as measured samples. These results apply only to the exact fixture and runtime recorded in each run.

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

## Native file-merge stress

Run this profile on Linux x64 with the existing YamPdf Docker toolbox. Fetch
the annotated project release tag and update `origin/main` before running it.

```text
bun tools/scripts/benchmark/run.script.ts --profile=stress --help
bun tools/scripts/benchmark/run.script.ts --profile=stress --release=vX.Y.Z --workload=merge-10-distinct-file
bun tools/scripts/benchmark/run.script.ts --profile=stress --release=vX.Y.Z --workload=merge-10-repeated-file
bun tools/scripts/benchmark/run.script.ts --profile=stress --release=v0.29.0 --workload=merge-200000-distinct-file
```

Replace `vX.Y.Z` with a published annotated project release. The runner resolves
the tag on the `origin/main` release history, reads the core version at that
revision, then stages the official Linux x64 glibc worker and manifest using
the release's SHA-256 checksums. Set `--output` to a new directory to choose an
evidence location. Set `--expected-corpus-sha256` to require an exact replay of
the ordered, length-framed fixture bytes.

The declared file workloads cover 10, 1,000, and 150,000 distinct and repeated
inputs, plus one 200,000 distinct-file workload. Each distinct input has its own
marker and field value and cycles the MediaBox, CropBox, and rotation. The
repeated corpus sends the same one-page path for every placement. Its nonzero
rotation and differing media and crop boxes exercise geometry preservation.
Each placed page must have a direct link to itself and an independently
registered editable text field.

Disk availability and corpus construction are recorded before worker timing.
The constrained worker and verification containers run separately with
network access disabled. The strict pypdf parser checks the catalog and every
page, box, rotation, link destination, field, widget and appearance. It
decodes the text-drawing operators on every page and compares ordered markers
and fonts. At 10 and 1,000 pages, Poppler corroborates the ordered text and
qpdf runs its full syntax check. At 150,000 pages, qpdf independently checks
the page count within the 2 GiB verification budget. Full qpdf syntax
verification exceeded 3 GiB on the repeated rehearsal, and Poppler form
processing delayed text verification. The 150,000-page pypdf run raises its
array limit to the declared count for the flat page and field arrays. The
summary records the verified worker, input and output digests, resource
policy, separate worker and verification times, and the actual oracle mode.
The runner records the request, expectations and output digests in its
summary and automatically removes reproducible generated artifacts after
container teardown is verified. Use `--retain-artifacts` to retain the request,
expectations, worker manifest and output for a later replay or downstream PDF
consumer. Generated input files are reproducible and are removed in both modes.
If teardown cannot be verified, the runner preserves the artifacts and records
the failed proof.

This profile emits native-worker evidence to its run directory. Retain validated receipts for both `merge-150000-distinct-file` and `merge-150000-repeated-file` on the same eligible project release before reporting the 150,000-input capability. The separate `merge-200000-distinct-file` receipt reports only that exact workload on its recorded worker, toolbox and host; it does not change application limits or establish a universal maximum. Comparator results still use the paired smoke profiles.
