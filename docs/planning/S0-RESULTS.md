# S0 results — evidence log

Sprint S0 of `docs/planning/ROADMAP.md`. Everything below was executed on this
machine; nothing is claimed without a command and a result. Spike code lives in
`spike/` (NOT production). Generated artifacts: `.cache/yampdf/` (git-ignored).

## Environment (recorded 2026-12-03)

| Item | Value |
|---|---|
| OS | WSL2 Ubuntu 22.04 (Linux x64, glibc), host DESKTOP-9CTQRS7 |
| Engine | **chrome-headless-shell 158.0.8127.107** (Chrome for Testing), SHA-256 of zip `a471489f6d63a8bf235009d2a74f4465e9adff3c79eb8620602775a284b999af`, fetched by `tools/scripts/engine/fetch-engine.script.ts` |
| Node (host) | v26.5.1 |
| Bun (host) | 1.4.3 |
| Rust (host) | rustc 1.99.0 / cargo 1.99.0 (not yet exercised — S1) |
| Python (host) | 3.10.12 |
| Docker | 29.1.3 native WSL daemon (`/usr/bin/docker`) |
| Toolbox image | `yampdf-toolbox` (ONE cumulative image, `docker/toolbox/Dockerfile`) |
| PHP (toolbox) | 8.2.36 CLI + FFI |
| qpdf (toolbox) | 11.3.0 |
| Dart Sass (toolbox) | 1.83.4 |
| Node (toolbox) | 22.13.0 |
| Python (toolbox) | 3.11.2 |
| Fonts | Liberation + DejaVu |

**Rejected path (owner veto, recorded)**: launching the host's desktop Chrome
under WSL pops keyring/password dialogs. All rendering now uses the pinned
headless-shell; scripts never invoke `google-chrome`.

**WSL gotcha**: the Windows Docker Desktop CLI on PATH talks to a different
daemon than native WSL dockerd; images built with one are invisible to the
other. All project scripts pin `/usr/bin/docker`.

## Executed checks

| # | Command | Result |
|---|---|---|
| 1 | `/usr/bin/docker build -t yampdf-toolbox docker/toolbox` | exit 0 |
| 2 | toolbox `php -v; qpdf --version; sass --version; node --version; python3 --version` | all print versions (table above) |
| 3 | `bun tools/scripts/engine/fetch-engine.script.ts` | checksum verified, `--version` prints 158.0.8127.107 |
| 4 | `bun tools/scripts/spike/render.script.ts` | exit 0 — label.pdf 24,757 B ~405 ms; invoice.pdf 167,840 B ~420 ms (warm engine) |
| 5 | `bun tools/scripts/spike/verify-pdf.script.ts …/label.pdf 100 50` | PASS — MediaBox 99.822×50.123 mm (Δ≤0.18 mm < 0.2 mm tol), 1 page, embedded fonts (selectable text) |
| 6 | `bun tools/scripts/spike/verify-pdf.script.ts …/invoice.pdf 210 297 2` | PASS — 4 pages 209.889×297.011 mm, text operators present |
| 7 | `bun tools/scripts/spike/merge.script.ts` (qpdf, NO browser) | PASS — 6 pages: 100×50 + 4×A4 + 100×50; source boxes preserved, no scaling |
| 8 | `bun tools/scripts/spike/bench.script.ts --counts 1,100,1000 --direct 3` | PASS — table below; `cleanupPass: true`, zero orphans |
| 9 | `bun tools/scripts/spike/smoke-js.script.ts` | PASS — 24,757 PDF bytes (node v26.5.1) |
| 10 | `bun tools/scripts/spike/smoke-js.script.ts` | PASS — 24,757 PDF bytes (bun 1.4.3) |
| 11 | `python3 tools/scripts/spike/smoke-python.py` | PASS — 24,757 PDF bytes (Python 3.10.12) |
| 12 | `bun tools/scripts/toolbox/toolbox.script.ts run php tools/scripts/spike/smoke-php.php` | PASS — 24,757 PDF bytes (PHP 8.2.36, proc_open worker; container sandbox exception documented in worker.mjs) |

## Benchmark (headless-shell 158, this machine, no network during renders)

| Mode | Count | Total ms | ms/label | Peak tree RSS |
|---|---|---|---|---|
| Reused engine (CDP, one job) | 1 | 208 | 208.3 | 462 MB |
| Reused engine | 100 | 17,285 | 172.9 | 477 MB |
| Reused engine | 1000 | 202,292 | 202.3 | 475 MB |
| Direct CLI cold per PDF (`--print-to-pdf`) | 3 samples | — | 264 / 291 / 387 (median 291) | not measured per-sample |
| Worker-per-job cold (smokes 9–12) | 1 each | ~30,600 | ~30 s incl. runtime+engine cold start under concurrent bench load | — |

**Honest reading**:
- Warm reuse beats direct CLI per label (172.9–208.3 ms vs 264–387 ms) but the
  roadmap hypothesis "100 labels ≤ 5 s" is **NOT met** with sequential
  spike-grade renders (17.3 s). The 120 ms fixed settle per label dominates;
  S1 must wait on lifecycle events instead of sleeping and pool contexts.
  1000 labels: 202 s vs hypothetical ≤30 s — same cause, not an architecture
  verdict yet.
- RSS is bounded (~475 MB peak for 1000 labels, no growth trend) — memory
  hypothesis holds.
- Worker-per-job cold start (~1–3 s idle; ~30 s measured while the 1000-batch
  saturated the machine) confirms: reuse within a job is mandatory; the Rust
  FFI path (S1) must be measured against warm CDP before claiming speed.
- Zero orphan processes after every run (`cleanupPass`).

## Dimensional note

Chrome quantizes mm→pt: 100 mm → 99.822 mm measured (Δ 0.178 mm), within the
provisional 0.2 mm tolerance. S1 defines the strict-mode diagnostic policy.

## Cleanup

`bench.mjs` asserts zero orphan engine processes; render/worker kill the
engine and remove temp profiles in `finally` on success/error/timeout.

## Not done in S0 (explicit)

- Rust core skeleton + FFI vs worker measurement (S1; rustc available).
- Lifecycle-event waits replacing fixed settle timeouts (S1).
- Visual regression baselines (S8); S0 verified dimensions/text only.
- Auto-updater: intentionally NOT implemented (roadmap forbids insecure updater in S0).
- macOS/Windows targets: not tested; Linux x64 only, as planned.