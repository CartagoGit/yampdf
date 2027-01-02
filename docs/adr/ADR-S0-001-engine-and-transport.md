# ADR-S0-001 — Render engine, transport and toolbox (S0 evidence)

- **Status**: accepted for S0; production decisions remain provisional until S1
- **Date**: 2026-12-03
- **Deciders**: owner (product constraints), qwen-4-max (implementation), claude-opus-4.5 (independent review)
- **Evidence**: `docs/planning/S0-RESULTS.md`, `.cache/yampdf/bench/bench-report.json` (generated)

## Context

S0 must prove the vertical path install → import → render → real PDF → cleanup
with modern CSS, measure batch economics against calling Chromium directly,
and decide the engine/transport candidates — without freezing irreversible APIs.

The first attempt used the host's desktop Chrome under WSL. **Rejected**: it
triggers keyring/password dialogs and window popups on the owner's machine.
The owner explicitly forbade launching desktop browsers.

## Decision

1. **Engine**: pinned **chrome-headless-shell** from Chrome for Testing
   (158.0.8127.107, SHA-256 `a471489f…b999af`), fetched by
   `tools/scripts/engine/fetch-engine.script.ts` into git-ignored `.cache/yampdf/engine/`.
   No UI, no keyring integration, trusted-content-only per Chromium guidance.
   Flags include `--password-store=basic --use-mock-keychain` defensively.
   Production will manage download/verification/pinning per
   `docs/planning/05-runtime-security.md`; S0 proves the mechanism.
2. **Transport candidate**: private worker process per job
   (`tools/scripts/spike/worker.script.ts`): JSON job on stdin, raw PDF on stdout, diagnostics on
   stderr, length-delimited by process boundaries — no shell interpolation,
   no daemon, no resident service. PHP consumes it via `proc_open` (toolbox),
   Python via `subprocess`, Node/Bun via `spawnSync`. All four smokes produced
   real PDF bytes from the same worker. Rust core + C ABI/FFI remains the S1
   candidate for the in-process fast path; worker is the universal fallback
   (ADR-005 stays P until FFI is measured).
3. **Styles**: real Dart Sass 1.83.4 (toolbox), never hand-interpreted CSS.
4. **PDF backend**: qpdf 11.3.0 (toolbox) for merge/split/inspect. Mixed-size
   merge preserved source MediaBoxes exactly (no scaling, no raster).
   `lopdf` comparison stays pending (S3).
5. **Toolbox**: ONE cumulative Docker image `yampdf-toolbox`
   (`docker/toolbox/Dockerfile`): PHP 8.2 + FFI, qpdf, Dart Sass, Node 22,
   Python 3.11, Chromium runtime libs, Liberation/DejaVu fonts. Built and run
   with `/usr/bin/docker` (native WSL daemon) — the Windows Docker Desktop CLI
   on PATH talks to a different daemon and must not be used.

## Evidence summary (this machine, WSL2 Ubuntu 22.04)

| Check | Result |
|---|---|
| Label 100×50 mm Grid/SCSS PDF | PASS — MediaBox 99.822×50.123 mm (Δ≤0.18 mm < 0.2 mm tol), selectable text (embedded fonts) |
| A4 invoice multi-page | PASS — 4 pages 209.889×297.011 mm, text operators present |
| qpdf merge mixed sizes, no browser | PASS — 6 pages, source boxes preserved |
| Batch reuse vs direct CLI | see S0-RESULTS benchmark table |
| Cleanup | PASS — zero orphan engine processes asserted after runs |
| PHP/Python/Node/Bun consumption | PASS — same worker, real PDF bytes each |

## Consequences

- Engine quantization (~0.18 mm on 100 mm) is real: S1 must define the
  strict-mode diagnostic policy and verify `preferCSSPageSize` vs explicit
  paper size paths; tolerance stays provisional 0.2 mm.
- Worker-per-job cold start (~1–3 s incl. engine launch) is too slow for
  single labels vs warm reuse (~0.2–0.4 s); S1 planner must pool/reuse the
  worker within a job and measure Rust FFI to beat it.
- Chrome-for-Testing is trusted-content-only: hostile HTML remains out of
  scope until a validated isolation strategy exists (ADR-011).
- Fixed settle timeouts in the spike are NOT production behavior; S1 waits on
  lifecycle events (fonts/images/network idle).
- License decided by owner: **BSD 3-Clause** (`LICENSE`); third-party
  inventory obligations unchanged.

## Alternatives considered

- Host desktop Chrome headless: rejected (WSL keyring dialogs, owner veto).
- Full Chrome-for-Testing binary: heavier; headless-shell suffices for
  trusted print-to-PDF and is the documented lightweight candidate.
- Playwright/Puppeteer dependency: avoided in the spike to measure the raw
  CDP path; production may adopt a vetted CDP client library (S1 decision).
- Gotenberg-style HTTP service: violates ADR-001 (no mandatory server).

## Addendum (2026-12-03): Rust core is the production architecture

The owner re-confirmed the original analysis decision: the product is ONE
Rust core + C ABI compiled once per platform, with thin per-language adapters
(Tier 1: TS/JS, PHP, Python, Rust; Tier 2 progressive: C/C++, Go, Java, .NET;
Tier 3 community via the public contract). The crate lives at `core/` and is
the only implementation: contract v0, CDP render session, lopdf PDF ops,
imposition, styles, atomic save, engine manager, framed worker transport and
C ABI. ADR-004/005 are ACCEPTED on recorded evidence (FFI-vs-worker and
parity measurements in docs/planning/S10-RESULTS-style gates under
tools/scripts/rust/). Verification is evidence-based: shared neutral fixtures
rendered by the core and judged by the independent qpdf oracle, parity gates
against recorded qpdf-measured baselines. CI follows the four validation
levels in 06-quality-ci.md (no Cartesian matrix explosion, no giant Docker).
Engine updates ship as signed manifests decoupled from adapter releases.