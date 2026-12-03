# YamPdf S0 spike (NOT production code)

Minimal vertical prototype proving the S0 exit gate of `docs/planning/ROADMAP.md`:
real PDFs with modern CSS, measured dimensions, batch economics, pure-PDF merge,
cleanup — all recorded with commands and environment in `docs/planning/S0-RESULTS.md`.

## Path under test

```
SCSS ──Dart Sass (toolbox)──▶ CSS
HTML+CSS ──Chrome headless CDP Page.printToPDF──▶ PDF bytes
PDFs ──qpdf (toolbox)──▶ merged PDF (no browser)
PDF ──spike/verify-pdf.mjs (independent byte parser)──▶ dimensions/pages/text
```

- Engine: host `google-chrome` (version pinned in the results log). Production will
  use a managed, integrity-verified Chrome-for-Testing download — S0 only needs a
  pinned, provenance-known binary.
- SCSS: real Dart Sass 1.83.4 inside the ONE toolbox image
  (`scripts/sass-docker.sh` wraps it as a local binary). Never hand-interpreted CSS.
- qpdf 11.3.0 inside the same toolbox image for structural PDF ops.
- All generated artifacts go to `.cache/yampdf/` (git-ignored). Fixtures are synthetic.
- JS is disabled per target except the trusted invoice fixture (explicit opt-in).
- Cleanup: browser killed + temp profile removed in `finally`; bench asserts zero
  orphan processes.

## Run

```bash
./scripts/toolbox.sh build                       # once
node spike/render.mjs                            # label 100x50mm + A4 invoice
node spike/verify-pdf.mjs .cache/yampdf/spike/label.pdf 100 50
node spike/verify-pdf.mjs .cache/yampdf/spike/invoice.pdf 210 297 2
node spike/merge.mjs                             # qpdf merge, mixed sizes
node spike/bench.mjs --counts 1,100 --direct 3   # batch vs direct Chromium CLI
```

`YAMPDF_CHROME` / `YAMPDF_SASS` override the binaries (e.g. point SASS at a
Chrome-for-Testing download or a host sass).

## Known spike-grade limits (honest)

- Settle waits are fixed timeouts, not lifecycle events (production must wait properly).
- `verify-pdf.mjs` parses uncompressed object headers only; compressed-xref PDFs
  need a real PDF library (S1+ oracle: qpdf/pypdf).
- Batch renders sequentially in one engine; concurrent contexts are S1 planner work.
- The 1000-label run is only executed if resources allow; results say what ran.