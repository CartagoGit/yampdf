# S8 results — hardening, CI and benchmark evidence (2026-12-03)

## Reference machine (benchmark gate, quality doc)

- CPU: Intel Core i7-10700F @ 2.90GHz (8C/16T)
- RAM: 16 GB (15995 MB total)
- OS: Linux 6.18.40.1-microsoft-standard-WSL2 (Debian bookworm userland, WSL2)
- Engine: chrome-headless-shell 158.0.8127.107 (pinned, SHA-256 verified)
- Fonts: Liberation/DejaVu (toolbox image); locale C.UTF-8
- Date: 2026-12-03; tool: `bun tools/scripts/spike/bench.script.ts --counts 1,100,1000`
- No network during measurement (engine pre-provisioned; first download measured separately in S0).

## Benchmark (wall time, peak RSS of engine tree)

| Labels | Total ms | ms/label | Peak RSS | PDF bytes |
|---|---|---|---|---|
| 1 | 175 | 174.8 | 501 MB | 24,757 |
| 100 | 2,550 | 25.5 | 594 MB | 2,475,700 |
| 1000 | 29,925 | 29.9 | 639 MB | 24,757,000 |

- Direct-CLI cold baseline (3 samples): 262 / 220 / 284 ms per label (median 262).
- Roadmap hypotheses: **100 ≤ 5 s → 2.55 s MET**; **1000 ≤ 30 s → 29.93 s MET**
  (margin is thin at 1000 on this machine; the planner's session recycling
  bounds RSS — 639 MB peak at 1000 with reuse vs ~475 MB target-per-label in S0).
- Orphans: none; cleanupPass: true.
- Honest note: this bench uses the S1 spike session (load+networkIdle waits as
  labeled by the tool); the production planner default is load-only with
  target reuse (S1-RESULTS: 20.6 ms/label). Numbers are evidence on THIS
  machine, not guarantees (quality doc: initial hypotheses).

## Shared contract fixtures (quality doc minimum cases)

`fixtures/contract/cases.json` (fixtureVersion 0) — 7 cases executed by
`core/contract/fixtures.spec.ts` with an independent qpdf oracle (pages + mm
boxes, never PDF-hash-only): grid, flex+calc+var, gradient+pseudo+SVG,
@page breaks+table, 100×50 label, unicode+local font, scss imports. All 7 pass.
Deferred from the minimum list (documented, not claimed): visual baselines at
fixed DPI (needs calibrated pipeline + human review), 1000-label fixture case
(covered by the bench instead), links/fonts extraction oracle beyond geometry.

## Hardening negative/edge tests (`core/hardening.spec.ts`, 10 pass)

- Damaged PDFs: garbage bytes, truncated PDF, merge with damaged input → errors, never silent success.
- Permission errors: read-only dir save → IO_ERROR; unreadable file inspect → error.
- Engine failure cleanup: missing binary → ENGINE_UNAVAILABLE; missing htmlFile → RESOURCE_MISSING; zero orphans after each.
- Two simultaneous jobs: parallel planners, both valid PDFs (A5+A4), zero orphans.
- Blocked network resources: unreachable image → bounded RENDER_TIMEOUT (30 s session cap), NOT an infinite hang; opt-in network wait also bounded; zero orphans. Honest finding: the load event waits for subresources, so a blackholed image times out — trusted local documents are the default; remote-resource policy is a documented limit.

## CI (`.github/workflows/validate.yml`)

- `gate`: structure/links/policy validate + tsc (every PR/push to develop/main).
- `core-suite`: engine cache + verified provision, toolbox image build (qpdf/pypdf/Sass/fonts), `bun test core/` (real PDFs), `bun test bindings/ts`, Python binding smoke (host python3).
- `ci`: aggregator job always executed for branch protection (quality doc).
- PHP smoke runs in the local pre-publish gate (toolbox + docker socket shim); per-PR toolbox PHP CI deferred to nightly matrix (documented in docs/quality.md).
- No secrets for forks; no registry publication.

## Totals

- `bun test core/ bindings/ts`: 114 tests (97 prior + 7 fixtures + 10 hardening), 0 fail.
- Independent peer review per slice (claude-opus-4.5), reproduced evidence.

## Deferred honestly (S8 phase 2 / later)

- Visual regression baselines (calibrated DPI, human review, no auto-snapshot updates).
- Native macOS ARM64 / Windows x64 runners and installation tests.
- Nightly matrix (runtimes × targets), security scanning, comparable benchmarks schedule.
- Release signing/SBOM automation and authorized registry publication.
- Engine candidate validation pipeline for phase-2 updater (signed metadata).