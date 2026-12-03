# S0 results — evidence log

Sprint S0 of `docs/planning/ROADMAP.md`. Everything below was executed on this
machine; nothing is claimed without a command and a result. Spike code lives in
`spike/` (NOT production). Generated artifacts: `.cache/yampdf/` (git-ignored).

## Environment (recorded 2026-12-03)

| Item | Value |
|---|---|
| OS | WSL2 Ubuntu 22.04 (Linux x64, glibc), host DESKTOP-9CTQRS7 |
| Kernel family | Linux (WSL2) |
| Chrome (host, pinned) | Google Chrome 151.0.7922.75 (`/usr/bin/google-chrome`) |
| Node (host) | v26.5.1 |
| Bun (host) | 1.4.3 |
| Rust (host) | rustc 1.99.0 / cargo 1.99.0 |
| Python (host) | 3.10.12 |
| Docker | 29.1.3 native WSL daemon (`/usr/bin/docker`) |
| Toolbox image | `yampdf-toolbox` (ONE cumulative image, `docker/toolbox/Dockerfile`) |
| PHP (toolbox) | 8.2.36 CLI + FFI |
| qpdf (toolbox) | 11.3.0 |
| Dart Sass (toolbox) | 1.83.4 |
| Node (toolbox) | 22.13.0 |
| Python (toolbox) | 3.11.2 |
| Fonts | Liberation + DejaVu (toolbox and host) |

**WSL gotcha found and documented**: the Windows Docker Desktop CLI on PATH
talks to a different daemon than the native WSL dockerd; images built with one
are invisible to the other. All project scripts pin `/usr/bin/docker`.

## Executed checks

| # | Command | Result |
|---|---|---|
| 1 | `/usr/bin/docker build -t yampdf-toolbox docker/toolbox` | exit 0 |
| 2 | `docker run yampdf-toolbox bash -c "php -v; qpdf --version; sass --version; node --version; python3 --version"` | all tools print versions (table above) |
| 3 | `node spike/render.mjs` | exit 0 — label.pdf 24,862 B in ~440 ms; invoice.pdf 167,945 B in ~451 ms (warm engine, includes navigation/settle) |
| 4 | `node spike/verify-pdf.mjs .cache/yampdf/spike/label.pdf 100 50` | PASS — MediaBox 99.822 × 50.123 mm (Δ ≤ 0.18 mm < 0.2 mm tolerance), 1 page |
| 5 | `node spike/verify-pdf.mjs .cache/yampdf/spike/invoice.pdf 210 297 2` | PASS — 4 pages, all 209.889 × 297.011 mm, text operators present (selectable text) |
| 6 | `node spike/merge.mjs` (qpdf, NO browser) | PASS — 6 pages: label 100×50 + 4×A4 + label 100×50; source boxes preserved, no scaling |
| 7 | `node spike/bench.mjs --counts 1,100 --direct 3` | see benchmark table below |

### Dimensional note (honest)

Chrome's `printToPDF` rounds CSS mm to integer pt at some step: 100 mm →
283.46 pt expected, measured 282.96 pt (99.822 mm); 50 mm → 142.11 pt. The
0.178 mm deviation is WITHIN the provisional 0.2 mm roadmap tolerance but is a
real engine quantization to record — S1 must verify with `preferCSSPageSize`
vs explicit paperWidth and decide the strict-mode diagnostic policy.

## Benchmarks (fill after run)

See `.cache/yampdf/bench/bench-report.json` (generated). Summary recorded in
ADR-S0-001.

## Cleanup

`bench.mjs` asserts zero orphan `chrome … yampdf-*` processes after all runs
(`cleanupPass`). Render kills the browser and removes the temp profile in
`finally` on success/error/timeout.

## Not done in S0 (explicit)

- 1000-label batch: run only if the 100-label economics justify it; recorded honestly.
- PHP/Python import smoke: pending next S0 slice (toolbox has PHP+FFI and Python ready).
- Worker-vs-FFI transport measurement: pending (needs the Rust core skeleton).
- Chrome-for-Testing pinned download with checksum: pending; S0 used the host's
  provenance-known Chrome 151. No auto-updater implemented (per roadmap).
- Visual regression baselines: S8 work; S0 verified dimensions/text only.