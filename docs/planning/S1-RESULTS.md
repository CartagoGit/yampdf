# S1 results — lifecycle waits evidence (updating as runs complete)

Sprint S1 first slice: replace the S0 spike's fixed settle sleeps with real
CDP lifecycle waits. Engine and environment identical to S0-RESULTS.md
(pinned chrome-headless-shell 158.0.8127.107, WSL2 Ubuntu 22.04).

## What changed

- `RenderSession` (reusable engine session): waits on `Page.loadEventFired`
  plus `Page.lifecycleEvent` `networkAlmostIdle`/`networkIdle` — engine-level
  signals that work with page JS disabled. No fixed per-label sleep.
- Two dead ends recorded honestly (both hung, both removed):
  - `Runtime.evaluate` with `awaitPromise` never resolves while
    `Emulation.setScriptExecutionDisabled` is on.
  - `requestAnimationFrame` never fires in headless-shell (no frames produced).
- `render.mjs`, `worker.mjs`, `bench.mjs` all delegate to the session.

## Executed checks

| # | Command | Result |
|---|---|---|
| 1 | `bun tools/scripts/spike/render.script.ts` | exit 0 — label.pdf 24,757 B (583 ms first render incl. engine warm-up), invoice.pdf 167,840 B (611 ms) |
| 2 | `bun tools/scripts/spike/verify-pdf.script.ts …/label.pdf 100 50` | PASS — 99.822×50.123 mm (same quantization as S0) |
| 3 | `bun tools/scripts/spike/verify-pdf.script.ts …/invoice.pdf 210 297 2` | PASS — 4 pages A4 |
| 4 | `bun tools/scripts/spike/bench.script.ts --counts 1,100,1000 --direct 3` | see table below |

## Benchmark (lifecycle waits, this machine)

| Wait strategy | Count | Total ms | ms/label | Peak RSS |
|---|---|---|---|---|
| load + networkIdle (REJECTED) | 100 | 57,328 | 573.3 | 436 MB |
| **load only (adopted)** | 1 | 95 | 95.4 | 433 MB |
| **load only** | 100 | 5,287 | 52.9 | 438 MB |
| **load only** | 1000 | 55,074 | 55.1 | ~440 MB |
| Direct CLI cold (baseline) | 3 | — | median 207 | — |

**Finding**: the engine's network-quiet window adds a ~500 ms floor per render —
worse than S0's 120 ms sleep. For trusted local documents the CDP `load`
lifecycle event already covers document + CSS + images + fonts; network wait is
now OPT-IN (`waitForNetwork`) for documents with remote subresources.

**Result**: 52.9–55.1 ms/label steady state (3.3–3.7× faster than S0's
172.9–202.3 ms). 100 labels = 5.29 s — within 6% of the roadmap ≤5 s hypothesis;
1000 labels = 55.1 s vs hypothetical ≤30 s: remaining gap is per-target
create/attach/navigate overhead, the S1 planner's next optimization (context
reuse / concurrent targets), NOT an engine verdict. cleanupPass true, zero
orphans. Single render: label 59 ms, invoice 103 ms warm.

Dimensions unchanged and verified: label 99.822×50.123 mm PASS, invoice 4×A4 PASS.

## Honest notes

- First-render latency includes engine startup; per-label steady state is the
  batch number that matters.
- The ~500 ms network-quiet floor was MEASURED (573 ms/label) and rejected as
  the default; see benchmark table.
## Target reuse (v-8c2c694f) — roadmap hypotheses MET

One CDP target per session, reused across sequential renders (navigate again;
create/attach/close only once per job, dropped on error). Re-measured on the
same machine, same pinned engine:

| Mode | Count | Total ms | ms/label | Peak RSS |
|---|---|---|---|---|
| Target reuse | 1 | 105 | 104.9 | 556 MB |
| **Target reuse** | **100** | **2,062** | **20.6** | 674 MB |
| **Target reuse** | **1000** | **23,587** | **23.6** | 719 MB |

- **100 labels ≤ 5 s: MET (2.06 s).** **1000 labels ≤ 30 s: MET (23.6 s).**
- 2.5× faster than target-per-label (52.9→20.6 ms/label); 8.4× faster than S0.
- cleanupPass true, zero orphans. Dimensions unchanged: label 99.822×50.123 mm
  PASS, invoice 4×A4 PASS (verify-pdf after reuse renders).
- RSS grows moderately with reuse (556→719 MB peak across batches) — bounded,
  no leak trend within a job; production planner must still cap job size and
  recycle sessions between jobs (S1 core work).
- Single renders: label 81 ms, invoice 83 ms warm (reuse path).

Remaining honest gap: RSS ~719 MB at 1000 labels is above the S0 ~475 MB
(target-per-label recycled memory more often). The planner must recycle the
session periodically; measure the trade-off in the S1 core, not assumed here.
