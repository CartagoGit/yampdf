# YamPdf spike tools (NOT production code)

Minimal vertical prototype proving the S0/S1 exit gates of `docs/planning/ROADMAP.md`:
real PDFs with modern CSS, measured dimensions, batch economics, pure-PDF merge,
cleanup — recorded with commands and environment in `docs/planning/S0-RESULTS.md`
and `S1-RESULTS.md`.

All TypeScript, run with **Bun** (owner tools convention, PROJECT-POLICY §3.1).
The PHP and Python smokes stay in their languages by documented necessity —
they exercise those exact runtimes as consumers.

## Path under test

```
SCSS ──Dart Sass (toolbox)──▶ CSS
HTML+CSS ──pinned headless-shell CDP Page.printToPDF──▶ PDF bytes
PDFs ──qpdf (toolbox)──▶ merged PDF (no browser)
PDF ──verify-pdf.script.ts (independent byte parser)──▶ dimensions/pages/text
```

- Engine: pinned **chrome-headless-shell 158.0.8127.107** (Chrome for Testing),
  SHA-256-verified via `tools/scripts/engine/fetch-engine.script.ts`. Never the
  host's desktop Chrome (owner veto; PROJECT-POLICY §3 — WSL keyring dialogs).
- Waits (S1): CDP lifecycle `load` by default; opt-in `waitForNetwork` for
  remote subresources. Measured: networkIdle adds a ~500 ms engine floor.
- SCSS: real Dart Sass 1.83.4 inside the ONE toolbox image
  (`tools/scripts/toolbox/sass-docker.script.ts`). Never hand-interpreted CSS.
- qpdf 11.3.0 inside the same toolbox image for structural PDF ops.
- All generated artifacts go to `.cache/yampdf/` (git-ignored). Fixtures synthetic.
- JS disabled per target except the trusted invoice fixture (explicit opt-in).
- Cleanup: engine killed + temp profile removed in `finally`; bench asserts
  zero orphan processes.

## Run

```bash
bun run toolbox build                            # once
bun run fetch-engine                             # pinned engine, checksum-verified
bun run spike:render                             # label 100x50mm + A4 invoice
bun run spike:verify .cache/yampdf/spike/label.pdf 100 50
bun run spike:verify .cache/yampdf/spike/invoice.pdf 210 297 2
bun run spike:merge                              # qpdf merge, mixed sizes
bun run spike:bench --counts 1,100,1000 --direct 3
bun tools/scripts/spike/smoke-js.script.ts       # Node/Bun consumer
python3 tools/scripts/spike/smoke-python.py      # Python consumer
bun run toolbox run php tools/scripts/spike/smoke-php.php   # PHP consumer
```

`YAMPDF_CHROME` / `YAMPDF_SASS` override the binaries (e.g. point CHROME at
another pinned headless engine, or SASS at a host sass).

## Known spike-grade limits (honest)

- `verify-pdf.script.ts` parses uncompressed object headers only; compressed-xref
  PDFs need a real PDF library (production oracle: qpdf/pypdf).
- Batch renders sequentially in one engine; concurrent contexts are planner work.
- The worker TS runs under `node --experimental-strip-types` inside the toolbox
  (Bun not yet in the image); host smokes use Bun natively.