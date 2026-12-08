---
id: s-3a30418d
title: "S0 spike: Docker toolbox and real PDF prototype"
kind: spike
status: done
type: proposal
track: s0
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T01:36:14.703Z
last-transition-id: 3249d04d-65fd-458c-8b27-0e307452779b
last-correlation-id: 3249d04d-65fd-458c-8b27-0e307452779b
last-transition-from: review
last-transition-at: 2026-12-03T02:18:53.153Z
shipped-in:
  - "f68acef6cc4f"
---

# s-3a30418d — S0 spike: Docker toolbox and real PDF prototype

## goal

Execute sprint S0 of docs/planning/ROADMAP.md: build the single reusable Docker toolbox image (PHP, qpdf, Dart Sass, Chrome-for-Testing candidates), produce a real dimensionally-verified 100x50mm Grid/SCSS PDF plus A4 invoice and mixed-size merge through a minimal prototype, measure batch 1/100/1000 timings and RSS against direct Chromium, verify cleanup, and record a go/no-go ADR with evidence.

## why

The roadmap gates every later sprint on S0 evidence: real PDF with modern CSS, measured dimensions, batch economics, worker vs FFI decision, licenses and clean-machine install. The host (WSL) has Chrome 151, Rust 1.99, Node 26, Bun 1.4 and Python 3.10 but lacks PHP, qpdf and Sass; per PROJECT-POLICY section 3 those go into ONE cumulative Docker toolbox image, never host installs.

## non-goals

- No production core, bindings or packaging (S1+ work)
- No insecure auto-updater; pinned verified engine only in S0
- No publishing to registries or license decision
- No hostile-content support; trusted synthetic fixtures only
- No previews/editors (S9+)

## slices

- global_gate: none

### S1 — Single Docker toolbox image with pinned tools
- **Status**: done
- **Files**: `new:docker/toolbox/Dockerfile`, `new:docker/toolbox/README.md`, `new:scripts/toolbox.sh`, `new:scripts/sass-docker.sh`, `new:scripts/fetch-engine.sh`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`docker build -t yampdf-toolbox docker/toolbox` exits 0 and `docker run yampdf-toolbox php -v` prints a PHP version"
- shipped-in: `73d730ac154e`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f68acef6cc4f, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Executed on this WSL machine: build exit 0 (native /usr/bin/docker daemon); container prints PHP 8.2.36, qpdf 11.3.0, sass 1.83.4, node v22.13.0, Python 3.11.2… — Independent Explore review APPROVE S1: single cumulative Dockerfile, pinned tools, /usr/bin/docker + --user uid:gid verified in scripts.

### S2 — Minimal render prototype: real 100x50mm Grid/SCSS PDF via CDP
- **Status**: done
- **Files**: `new:spike/render.mjs`, `new:spike/fixtures/label.scss`, `new:spike/fixtures/label.html`, `new:spike/fixtures/invoice.html`, `new:spike/verify-pdf.mjs`, `new:spike/README.md`, `new:spike/worker.mjs`, `new:spike/smoke-js.mjs`, `new:spike/smoke-php.php`, `new:spike/smoke-python.py`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`node spike/render.mjs` exits 0 producing a label PDF whose measured MediaBox is 100x50mm within 0.2mm"
- shipped-in: `73d730ac154e`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f68acef6cc4f, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Executed: render exit 0 (label.pdf 24,757 B ~405 ms); verify-pdf.mjs PASS MediaBox 99.822x50.123 mm (delta 0.178 mm < 0.2 mm). README engine description correc… — Independent Explore review APPROVE S2 after requested docs fix: pinned headless-shell described (never host Chrome), override example corrected.

### S3 — Batch, merge, cleanup and benchmarks vs direct Chromium
- **Status**: done
- **Files**: `new:spike/bench.mjs`, `new:spike/merge.mjs`, `new:docs/adr/ADR-S0-001-engine-and-transport.md`, `new:docs/planning/S0-RESULTS.md`, `LICENSE`, `README.md`, `package.json`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`node spike/bench.mjs` exits 0 recording 1/100 label timings and RSS with zero orphan chrome processes afterwards"
- shipped-in: `73d730ac154e`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f68acef6cc4f, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Executed --counts 1,100,1000 --direct 3: exit 0; 208 ms / 17,285 ms / 202,292 ms; peak tree RSS 462/477/475 MB; orphans empty, cleanupPass true. qpdf merge 6 p… — Independent Explore review APPROVE S3: bench/merge/worker/smokes + ADR-S0-001 + results log verified against real numbers.

## acceptance

- `docker build -t yampdf-toolbox docker/toolbox` exits 0 and `docker run yampdf-toolbox php -v` prints a PHP version
- `node spike/render.mjs` exits 0 producing a label PDF whose measured MediaBox is 100x50mm within 0.2mm
- `node spike/bench.mjs` exits 0 recording 1/100 label timings and RSS with zero orphan chrome processes afterwards
