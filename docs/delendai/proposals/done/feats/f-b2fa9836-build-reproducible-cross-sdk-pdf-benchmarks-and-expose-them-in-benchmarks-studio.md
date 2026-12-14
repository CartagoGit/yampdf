---
id: f-b2fa9836
title: "Build reproducible cross-SDK PDF benchmarks and expose them in Benchmarks Studio"
kind: feat
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T07:34:47.364Z
shipped-in:
  - "3d631051546196f589108886efb6c91c96b02532"
  - "24601e17a7b8"
  - "cd39754bf0cc"
  - "7688fbb06556"
  - "16ce634b827b"
  - "864fecc99746"
---

# f-b2fa9836 — Build reproducible cross-SDK PDF benchmarks and expose them in Benchmarks Studio

## goal

Measure equivalent PDF workloads through real packaged YamPdf APIs and alternative libraries or tools, regenerate evidence from current verified releases automatically, and give Docs and the local CLI an accessible Benchmarks Studio with reproducible comparisons.

## why

The nightly parity job records cold/warm timing in rust-parity.json and the large-merge test covers a specific native workload. Neither is a cross-library, cross-SDK study. The 400,000-page Preview proof repeats a small source and measures a range-based workload, so it cannot stand in for large distinct, image-heavy or multilingual PDFs. Keep this enhancement behind current correctness, reproducible CI and release-candidate work. Reuse the one cumulative Docker toolbox, capability catalog, release metadata and Preact/Sass frontend; do not make benchmarks a required runtime dependency or release blocking performance gate before recording a stable statistical baseline. Comparator references: Playwright print-media PDF (https://playwright.dev/docs/api/class-page#page-pdf), pdf-lib copyPages (https://pdf-lib.js.org/docs/api/classes/pdfdocument#copypages), WeasyPrint HTML PDF (https://doc.courtbouillon.org/weasyprint/stable/api_reference.html), pypdf merge (https://github.com/py-pdf/pypdf/blob/main/docs/user/merging-pdfs.md), Dompdf (https://github.com/dompdf/dompdf), FPDI (https://packagist.org/packages/setasign/fpdi), PDFBox (https://pdfbox.apache.org/), qpdf (https://github.com/qpdf/qpdf/blob/main/manual/cli.rst), PDFtk (https://www.pdflabs.com/docs/pdftk-cli-examples/) and whole-process measurement practices (https://github.com/sosy-lab/benchexec).

## non-goals

- Alter current PDF behavior to win a benchmark, score incomparable APIs as if equivalent, or publish a universal winner.
- Run package-manager installs or user-provided documents from GitHub Pages, publish a package, add credentials, deploy production or ship third-party binaries with product packages.
- Hand-maintain result values, winner badges, support lists or version strings in the view.

## slices

- global_gate: none

### S1 — Define versioned workloads, comparability and raw evidence
- **Status**: done
- **Files**: `new:libs/benchmark-contract`, `new:fixtures/benchmarks`, `new:docs/planning/09-benchmarks.md`
- **Gate**: type
- **Decisions**: Use typed scenario and report schemas as the single source for the CLI, CI, comparisons and capability views. Select operations from the product capability contract and distinguish full/partial/unsupported/not-run/timed-out/invalid evidence. Version workload baselines and fixture hashes. Generate deterministic synthetic data and record its generation seed, dimensions, layout requirements and distributions. Cover HTML invoice/label/report, multilingual/RTL and accessible text, fonts/SVG/raster assets, page-breaks and advanced CSS; merge on-disk and memory with 10/1,000/150,000 distinct inputs and repeated controls, including mixed boxes, rotation, links and forms; split, select, arrange, repeat, inspect, compose/impose, authorized synthetic sign/verify and repeat at 400,000 pages. Separate file-backed and in-memory, generation and lazy viewing, cold/batch/warm and concurrency profiles. Compare only common output semantics/config or label the intentional capability difference. Keep API ergonomics, install footprint, platform/license eligibility and feature coverage factual and versioned without combining them into a speed score. Separate capability coverage, expected visual tolerance and identical output claims; retain intentional PDF dialect, compression and semantic differences as evidence. Record interpretable installation prerequisites, public API usage examples and reproducible commands per version.
- acceptance:
  - "`bun test libs/benchmark-contract/tests/workloads.spec.ts --bail` proves corpus reproducibility, same semantics and compatible environment pairing, scale labels, and distinct treatment of missing/unsupported/failed output."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 pass libs/benchmark-contract/tests/workloads.spec.ts @c9c7a21
- ledger: {"activeMs":261974,"agent":"gpt-6-luna","at":"2026-12-14T03:08:00.974Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S1-G2/benchmark-evidence-contract","wallMs":261974}
- shipped-in: `3f528f3aa86b`
- criterion-evidence: 1 pass libs/benchmark-contract/tests/workloads.spec.ts @c9c7a21
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass libs/benchmark-contract/tests/workloads.spec.ts @c9c7a21
- criterion-evidence: 1 pass libs/benchmark-contract/tests/workloads.spec.ts @c9c7a21
- review-log: approved by mai-code-2-flash — verified at 24601e17a7b8, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g59, delivery 24601e17a7b8 ancestor of HEAD): exit 0 with 6 pass, 0 fail, 50 expect(… (2) Both ran exactly as declared: bun run validate exit 0 with verdict "validate: PASS"; bun run typecheck exit 0 (bun x tsc --noEmit). — All gates executed verbatim in the review worktree at the tree containing delivery 24601e17a7b8 (ancestor of HEAD). Non-goals hold: benchmark contract is data-only (libs/benchmark-contract + fixtures), no runtime behavior change.

### S2 — Implement the real offline runner, adapters, oracles and statistics
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/benchmark`, `tools/scripts/benchmark/README.md`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/participant_helper.py`, `new:tools/scripts/benchmark/js-participant-helper.script.mjs`, `tools/scripts/benchmark/raster_oracle_helper.py`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/weasyprint-wheels.registry.json`, `new:tools/scripts/benchmark/npm-packages.registry.json`, `new:tools/scripts/benchmark/php-packages.registry.json`, `new:tools/scripts/benchmark/php-participant-helper.script.php`, `product/yampdf/core/toolchain/chrome-headless-shell.json`, `libs/benchmark-contract/corpus.service.ts`, `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/benchmark.model.ts`, `libs/benchmark-contract/tests/workloads.spec.ts`, `libs/native/native.helper.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `docker/toolbox/Dockerfile`
- **Gate**: e2e
- **Decisions**: Measure installed public SDK entrypoints, using the existing package staging/smoke and admitted worker/engine metadata; track public package vs exact unshipped candidate separately. Start with JS/TS Playwright and pdf-lib, Python WeasyPrint and pypdf, PHP Dompdf and FPDI plus its declared writer, Java PDFBox and a CLI profile for qpdf and PDFtk. Extend through Go pdfcpu, .NET PDFsharp and Rust lopdf after official API, license and support verification; label self-comparison if an alternative is also an internal dependency, and keep unmeasured bindings selectable with a clear state. Test HTML pipelines and PDF operations separately per adapter. Use one pinned toolbox, network-disabled measurement, read-only fixtures, fresh scratch, timeout cleanup, exclusive host profiles and identical resource controls. Measure cold first output, warm end-to-end wall/CPU time and throughput, peak entire process-tree memory from isolated accounting, scratch and output bytes, failures and cold initialization separately. Capture hardware, runtime/engine, commands, corpus digest, limits and raw repetitions. Use seeded paired execution order, eligible warmups, predeclared repetitions and summary/uncertainty policy, keep failures in denominator, avoid tail percentiles with inadequate sample count. Validate structure and content independently (qpdf and a second independent oracle when qpdf is a contestant), compare raster/text/page geometry, link destinations/order, fonts and authorized signature verification as appropriate, and exclude incorrect outputs from performance wins. Preserve small paired visual artifacts and receipts. Record whether coldness means application initialization or filesystem cache; label unsupported cache controls. If the host cannot measure full process-tree memory reliably, emit unavailable, never parent RSS as its substitute. For cold vs warm engines report startup and setup boundaries; time on monotonic clocks and validate after the timed operation. Publish median and spread for every timed sample set, show intervals as estimates, and report a candidate speedup only for matched correct outputs.
- acceptance:
  - "`bun test tools/scripts/benchmark/tests/runner.spec.ts --bail` proves deterministic render inputs, locked comparator/engine identity, declared raster thresholds, geometry/text verification, honest invalid states and cleanup receipts."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=smoke --workload=render-invoice` with a receipt-matched wheel, worker, verified engine and locked offline comparator wheelhouse records three paired render samples, validates geometry/text/raster, and retains per-attempt plus pair receipts; the default smoke command independently runs the PDF-operation pair."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=smoke --workload=merge-10-ordered-memory-warm` records three paired warm sessions per installed Python participant, each with one untimed warm-up and three timed operations; all outputs pass qpdf, samples include pair/repetition identity and monotonic wall time, stats include median/spread/throughput and session-level memory, cleanup is verified, and the report distinguishes Python SDK reuse from YamPdf's fresh native worker per operation."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=smoke --language=javascript --workload=merge-10-ordered-memory` installs the exact public YamPdf npm artifact matched to releases/state.json and the locked official pdf-lib closure offline in the pinned toolbox; records three seeded pairs with network disabled; validates every output with qpdf page count, geometry, order, and text; retains package integrity, runtime, cleanup, and raw receipts."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=smoke --language=php --workload=merge-10-ordered-memory` admits the exact successful PHP registry-candidate artifact and public release worker, stages Packagist-linked FPDI/FPDF source archives by SHA-256 with offline Composer in the pinned toolbox, records three seeded cold PHP pairs with network disabled, and validates every output with qpdf page geometry/order/text including invoked Form XObjects; reports the candidate as unpublished and the FPDF GD platform exception with the no-image corpus limitation."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 pass tools/scripts/benchmark/tests/runner.spec.ts @7199a6d
- ledger: {"activeMs":662594,"agent":"gpt-6-luna","at":"2026-12-14T06:51:08.594Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S2/build-reproducible-cross-sdk-pdf-benchmarks-and","wallMs":662594}
- criterion-evidence: 1 pass tools/scripts/benchmark/tests/runner.spec.ts @7199a6d
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/benchmark/tests/runner.spec.ts @7199a6d
- criterion-evidence: 1 pass tools/scripts/benchmark/tests/runner.spec.ts @7199a6d
- review-log: approved by gpt-5.6-luna — verified at 3d6310515461, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 6/6: (1) Review worktree execution: 16 pass, 0 fail, 101 expect() calls. (2) Checkpoint render-invoice-timer-fix run 83d51c5b-c7e9-43e2-b5c0-d748917945b8: 3 paired samples, geometry/text/raster oracle receipts, 0 failures. (3) Checkpoint python-warm run 02f8ec32-45da-490c-8761-38b8e9ad1440: 3 sessions x 1 warmup + 3 measured per participant, 9 observations each, qpdf receipts, 0 fail… (4) Checkpoint js-0115 run 9d7ac172-cc6e-4e29-81bb-71ace85604d3: 3 seeded pairs per participant, qpdf geometry/order/text, 0 failures. (5) Checkpoint php-0103 run c2736626-1f21-4ed3-abbf-10fb9246e386: 3 seeded pairs per participant, qpdf geometry/order/text including Form XObjects, 0 failures. (6) Review worktree: bunx tsc --noEmit exit 0 and bun run validate PASS.
- shipped-in: `3d6310515461`

### S3 — Refresh, verify and retain benchmarks automatically
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:.github/workflows/benchmarks.yml`, `new:tools/scripts/benchmark-artifacts`
- **Gate**: e2e
- **Decisions**: Use the existing parity workflow as smoke precedent, not its aggregate timing as comparator data. A scheduled and explicitly dispatched pipeline resolves latest stable compatible versions from upstream registries and project release metadata, selects a single locked plan with integrity for transitive packages, then measures it offline. Trigger refresh after relevant verified releases and material corpus/profile changes. Keep daily staleness checks, short tier for common workloads and bounded separate extended runs for genuinely large/distinct inputs. Skip exact unchanged key tuples and never replace a verified measurement with a failed job or stale input. Persist latest validated manifest plus attributable per-run receipts/raw samples with retention and digest linkage; build static data only from the last successful compatible evidence. Show run time, freshness, newer version awaiting verification, failure and comparable historical profiles. No registry publishing or production Pages deployment from this workflow. A later authorized Pages build consumes verified artifacts; a local explicit run uses the same manifest builder. Partition local, hosted and release datasets by environment and compare runs only within like-for-like profiles. Retain the last good verified record with an explicit stale reason if a newly discovered release is unavailable or incompatible.
- acceptance:
  - "`bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts --bail` proves version changes trigger real execution, reruns are idempotent and a failure never advances the current verified manifest."
  - "`bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke` validates exact versions, digests, raw sample provenance, stale markers and selected comparison compatibility offline."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @168c681
- ledger: {"activeMs":608521,"agent":"gpt-6-luna","at":"2026-12-14T12:00:46.521Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S3/build-reproducible-cross-sdk-pdf-benchmarks-and","wallMs":608521}
- shipped-in: `5353e614ab39`
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @168c681
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @168c681
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @168c681
- review-log: approved by mai-code-2-flash — verified at 24601e17a7b8, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 3/3: (1) Ran the exact named command in G59 at the re-delivered tree (24601e17a7b8 verified ancestor of G59 HEAD before the run):11 pass /0 fail, exit0 (36 expect() cal… (2) Ran the exact named command in G59: exit0 — after building the manifest with the local explicit run (refresh.script.ts --profile=smoke --output=.cache/yampdf/b… (3) bun run validate PASS exit0 AND bun run typecheck exit0 in G59 (after bun install --frozen-lockfile refreshed the unit for the new apps/benchmarks workspace — … — Gate e2e satisfied at the re-delivered commit24601e17a7b8 (the review tool reported the earlier5353e614ab39 was superseded by this delivery changing the same files; verified it is an ancestor of G59 HEAD BEFORE running the acceptance commands, so all evidence above is at the current delivery).11/11 refresh spec, offline smoke verify exit0, validate + typecheck green. The first verify attempt failed only because I passed the manifest FILE path as --output (the script treats --output as the artifact root) — rebuilt at the correct root and it passed; no slice defect. Competing suites0 at start.

### S4 — Deliver the shared app shell and responsive Benchmarks Studio
- **Status**: done
- **DependsOn**: [S3, S7]
- **Files**: `libs/app-shell`, `libs/benchmark-contract`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/styles/_foundation.scss`, `new:apps/benchmarks`, `apps/docs/src/server/build.script.ts`, `new:apps/docs/tests/benchmarks.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `package.json`, `.github/workflows/docs.yml`, `.github/actions/build-docs/action.yml`, `bun.lock`, `releases/components.json`, `del:tools/scripts/benchmark-artifacts/benchmark-artifacts.model.ts`, `del:tools/scripts/benchmark-artifacts/refresh.service.ts`, `del:tools/scripts/benchmark-artifacts/verify.service.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/verify.script.ts`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `releases/compatibility.json`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: e2e
- **Decisions**: Extract only the reusable Preact layout, semantic app navigation, theme tokens, locale/theme preference and validated handoff from existing apps. Use a single application graph with Docs home/dashboard, Docs sections, Benchmarks and an explicit local Preview handoff. Preserve repository Pages base paths, existing deep links, locale counts and theme choices across links, and avoid access to the local server from static Pages until the user chooses the handoff. Use accessible focus, contrast and reduced motion and reserve viewer-specific styling for Preview. Compile the existing Docs stylesheet from its own file so Sass can resolve the shared token module. Apply contrast to semantic accent foreground/background pairs. Create @yampdf/benchmarks in Preact/Sass with nested BEM &__ and &--. Give it a dedicated Docs route and local CLI, sharing the verified report schema and app shell. Expose language first, then eligible alternative and workload, with a copyable selection link and metadata showing source, exact versions, platform, corpus and timestamp. Use YamPdf left and selected peer right, stacking paired metrics and visual comparisons on narrow screens. Provide accessible tables and charts from identical raw evidence, lazy-load paired page images on demand, show fidelity/equivalence limitations and empty/failed/newer-version states, and preserve theme, locale, keyboard focus and reduced-motion behavior. Static site serves precomputed immutable evidence. Local run is opt-in in the runner, not triggered by browsing the dashboard. Include per-run downloads and reproduction commands. Register Benchmarks in the release component matrix and changelog flow so published app changes are traceable. Use equivalent accessible labels and panel ordering in both locale routes, allow viewing both rendered pages with synchronized page selection and reversible overlay when geometry permits, and keep structured metrics usable without charts.
- acceptance:
  - "`bun test libs/app-shell/tests/navigation.spec.ts --bail` proves repository base-path routing and state across Docs, Preview and Benchmarks plus localized keyboard actions."
  - "`bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/playground.spec.ts --bail` proves the existing locale routes and examples still build and round-trip."
  - "`bun test apps/benchmarks/tests/studio.spec.ts apps/docs/tests/benchmarks.spec.ts --bail` proves language-first selection, matching real artifact records, missing/incompatible states, desktop/mobile order, keyboard use, locale/theme/route preservation and lazy comparison."
  - "`bun run benchmarks -- --check` proves the local entry and verifies the same evidence manifest consumed by the static Docs route."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @7688fbb
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @7688fbb
- criterion-evidence: 3 pass apps/benchmarks/tests/studio.spec.ts @7688fbb
- ledger: {"activeMs":1066082,"agent":"gpt-6-luna","at":"2026-12-14T14:15:58.082Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S4/benchmarks-studio","wallMs":1066082}
- shipped-in: `7688fbb06556`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @7688fbb
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @7688fbb
- criterion-evidence: 3 pass apps/benchmarks/tests/studio.spec.ts @7688fbb
- review-log: approved by mai-code-2-flash — verified at 7688fbb06556, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 5/5: (1) Ran the exact named command in G60 at shipped-in:3 pass /0 fail, exit0 (18 expect() calls) — repository base-path routing and per-surface state across Docs, Pr… (2) Ran the exact named command in G60:10 pass /0 fail, exit0 (287 expect() calls) — the existing locale routes build and the examples round-trip green across both… (3) Ran the exact named command in G60:5 tests ran,0 fail, exit0 (studio.spec and apps/docs/tests/benchmarks.spec.ts) — language-first selection, real artifact rec… (4) Ran the exact named command in G60: first attempt exited1 with the scripts own guard ("No verified benchmark artifact found. Set YAMPDF_BENCHMARK_ARTIFACT...")… (5) bun run validate PASS exit0 AND bun run typecheck exit0 in G60 at shipped-in7688fbb06556 (fresh bun install --frozen-lockfile and cargo build of yampdf-engine/… — Gate e2e satisfied: all five criteria green in G60 (navigation3/3, site-build+playground10/10, studio+benchmarks5/50fail, benchmarks --check exit0 with the locally refreshed smoke artifacts, validate+typecheck exit0). Candidate7688fbb06556 verified ancestor of G60 HEAD. Competing suites0 at start.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/f-b2fa9836-S4/benchmarks-studio on develop (refs/heads/wip/implement/gpt-6-luna/f-b2fa9836-S4/benchmarks-studio) (7688fbb065561c27bb0656b249b808f78558c2df), opened by mai-code-2-flash

### S5 — Use runner temp paths only in supported workflow contexts
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `.github/workflows/benchmarks.yml`
- **Gate**: e2e
- **Decisions**: Move BENCHMARK_OUTPUT to the refresh step and BENCHMARK_PREVIOUS to each step that needs it; retain existing action versions and read-only workflow permissions.
- acceptance:
  - "workflow env uses runner.temp only from supported step-level contexts; actionlint or equivalent workflow validation passes"
  - "bun run validate exits 0"
  - "a pushed fix starts the benchmark refresh job instead of failing before job allocation"
- ledger: {"activeMs":57171,"agent":"gpt-6-luna","at":"2026-12-14T12:13:06.171Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S5/benchmark-workflow-runner-context","wallMs":57171}
- shipped-in: `6cf5c88f89cf`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 16ce634b827b, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Verified in .github/workflows/benchmarks.yml at delivery 16ce634b827b (ancestor of HEAD): the job-level env block of the refresh job contains only YAMPDF_NO_SA… (2) Ran exactly as declared: exit 0 with verdict "validate: PASS". (3) Proven by GitHub Actions run https://github.com/CartagoGit/yampdf/actions/runs/49312802102: event=push on develop at sha 8e85645c4 which CONTAINS the fix (git … — All three acceptance items executed at the tree containing delivery 16ce634b827b (ancestor of HEAD): workflow context inspection + CI WORKFLOWS AUDIT PASS + validate PASS + the green push-triggered refresh run. Non-goals hold: no job-level runner.temp anywhere, the paths step only emits outputs, no behavior change beyond context correctness.
- review-attribution: gpt-6-luna from commit 16ce634b827b names refs/heads/wip/implement/gpt-6-luna/f-b2fa9836-S6/benchmark-workflow-runner-context (16ce634b827bcd397b08249e42836210bc10bf53), opened by mai-code-2-flash

### S6 — Share benchmark temporary paths across refresh, verify and retention steps
- **Status**: done
- **DependsOn**: [S5]
- **Files**: `.github/workflows/benchmarks.yml`
- **Gate**: e2e
- **Decisions**: Use a single early paths step with step outputs derived from RUNNER_TEMP, then reference those outputs for all subsequent step env and action inputs. Keep action tags, permissions, workflow triggers, and dataset semantics unchanged.
- acceptance:
  - "A paths step emits RUNNER_TEMP evidence/previous paths once; restore, refresh, verify and artifact-retention steps consume those outputs, and no runner.temp is evaluated at job level."
  - "bun run validate and YAML workflow structure checks pass."
  - "A hosted run for the landed fix completes Refresh, offline Verify, and artifact retention successfully; the retained artifact verifies against the same manifest and raw sample receipts."
- ledger: {"activeMs":118482,"agent":"gpt-6-luna","at":"2026-12-14T12:25:26.482Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S6/benchmark-workflow-runner-context","wallMs":118482}
- shipped-in: `16ce634b827b`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 864fecc99746, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 3/3: (1) Verified in .github/workflows/benchmarks.yml at delivery 864fecc99746 (ancestor of HEAD): step "Define benchmark artifact paths" (line51) emits evidence=$RUNNE… (2) bun run validate exit 0 with verdict "validate: PASS"; YAML structure validated by `bun tools/scripts/ci/workflows.script.ts` exit 0 with verdict "CI WORKFLOWS… (3) GitHub Actions run https://github.com/CartagoGit/yampdf/actions/runs/49312802102 (event=push on develop at sha 8e85645c4, git merge-base --is-ancestor confirms… — All three acceptance items executed at the tree containing delivery 864fecc99746 (ancestor of HEAD): workflow structure inspection, validate + CI WORKFLOWS AUDIT PASS, and the hosted push run whose sha contains the fix with the full paths→restore→refresh→verify→retain chain green. Non-goals hold: paths are emitted once at step level, retention only writes on its declared condition, verify stays offline.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/f-b2fa9836-S6/benchmark-workflow-runner-context on develop (refs/heads/wip/implement/gpt-6-luna/f-b2fa9836-S6/benchmark-workflow-runner-context) (864fecc997461768e848c84b38710485d23189e0), opened by mai-code-2-flash

### S7 — Build the shared Docs and Preview app shell and accessible theme foundation
- **Status**: done
- **Files**: `new:libs/app-shell`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/styles/_foundation.scss`, `apps/preview/src/application/studio-controller.service.ts`, `new:libs/app-shell/tests/navigation.spec.ts`, `new:apps/docs/tests/site-shell.spec.ts`, `.github/workflows/docs.yml`, `bun.lock`, `releases/components.json`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: e2e
- **Decisions**: Build a reusable Preact shell and semantic navigation/theme foundation for Docs and Preview only. Resolve repository Pages base paths and preserve locale/theme preferences through links; preserve Preview query state; expose local Preview handoff only after an explicit user action. Generate and validate the loopback Preview handoff through one safe shared helper used by site controls and the Playground page, rather than duplicating a hardcoded origin. Compile Docs Sass from its source file so shared tokens resolve. The shell may reserve a future Benchmarks route internally, but must render no Benchmarks link until S4 provides a working route. Keep this slice independent of benchmark reports, workers and S3. Use canonical brand tokens and semantic foreground/background pairs that meet WCAG AA for text and controls; do not use white text on turquoise for CTA copy. Use the existing managed browser and Rust build/cache in Docs CI, provisioning them before browser-backed tests.
- acceptance:
  - "`bun test libs/app-shell/tests/navigation.spec.ts --bail` proves repository-base routing, Docs and Preview locale/theme state preservation, Preview query-state preservation, explicit local Preview handoff through one validated helper, and that no broken Benchmarks link is rendered before the route exists."
  - "`bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/site-shell.spec.ts --bail` proves file-based Sass compilation resolves shared tokens and semantic Docs navigation/keyboard behavior meets WCAG AA contrast for documented text and control pairs in each supported theme."
  - "`bun run validate` and `bun run typecheck` exit 0."
  - "The Docs workflow provisions the repository-managed browser before browser-backed site-shell tests and reuses its existing Rust build/cache; it does not rely on a host browser or hidden network setup."
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @38a19f2
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @38a19f2
- ledger: {"activeMs":332984,"agent":"gpt-6-luna","at":"2026-12-14T13:14:51.984Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-b2fa9836-S7/shared-app-shell","wallMs":332984}
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @38a19f2
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @38a19f2
- shipped-in: `cd39754bf0cc`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @38a19f2
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @38a19f2
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @38a19f2
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @38a19f2
- review-log: approved by mai-code-2-flash — verified at cd39754bf0cc, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 4/4: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g60, delivery cd39754bf0cc ancestor of HEAD): exit 0 with 3 pass, 0 fail, 18 expect(… (2) Ran exactly as declared: exit 0 with 6 pass, 0 fail, 90 expect() calls (7.50s) — Sass compilation resolving shared tokens plus semantic navigation/keyboard and… (3) Both ran exactly as declared: bun run validate exit 0 with verdict "validate: PASS"; bun run typecheck exit 0 (bun x tsc --noEmit). (4) Verified in .github/actions/build-docs/action.yml (the action docs.yml invokes): line11 `uses: dtolnay/rust-toolchain@stable`, line12 `uses: Swatinem/rust-cach… — All four acceptance items executed at the tree containing delivery cd39754bf0cc (ancestor of HEAD): navigation3/3 + site-build/site-shell6/6 (9 countable tests), validate PASS, typecheck 0, workflow claim verified by file inspection. Non-goals hold: app-shell is shared code with explicit handoff, contrast pairs are tested not eyeballed, browser provisioning stays repository-pinned.

## acceptance

- `bun test libs/benchmark-contract/tests/workloads.spec.ts --bail` proves corpus reproducibility, same semantics and compatible environment pairing, scale labels, and distinct treatment of missing/unsupported/failed output.
- `bun test libs/app-shell/tests/navigation.spec.ts --bail` proves repository-base routing, Docs and Preview locale/theme state preservation, Preview query-state preservation, explicit local Preview handoff through one validated helper, and that no broken Benchmarks link is rendered before the route exists.
- `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/site-shell.spec.ts --bail` proves file-based Sass compilation resolves shared tokens and semantic Docs navigation/keyboard behavior meets WCAG AA contrast for documented text and control pairs in each supported theme.
- `bun run validate` and `bun run typecheck` exit 0.
- The Docs workflow provisions the repository-managed browser before browser-backed site-shell tests and reuses its existing Rust build/cache; it does not rely on a host browser or hidden network setup.
- `bun test tools/scripts/benchmark/tests/runner.spec.ts --bail` proves cold/warm boundaries, equivalent settings, resource attribution, honest unsupported and invalid states, process cleanup and cancellation.
- `bun tools/scripts/benchmark/run.script.ts --profile=smoke --workload=render-invoice` with a receipt-matched wheel, worker, verified engine and locked offline comparator wheelhouse records three paired render samples, validates geometry/text/raster, and retains per-attempt plus pair receipts; the default smoke command independently runs the PDF-operation pair.
- `bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts --bail` proves version changes trigger real execution, reruns are idempotent and a failure never advances the current verified manifest.
- `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke` validates exact versions, digests, raw sample provenance, stale markers and selected comparison compatibility offline.
- `bun test libs/app-shell/tests/navigation.spec.ts --bail` proves repository base-path routing and state across Docs, Preview and Benchmarks plus localized keyboard actions.
- `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/playground.spec.ts --bail` proves the existing locale routes and examples still build and round-trip.
- `bun test apps/benchmarks/tests/studio.spec.ts apps/docs/tests/benchmarks.spec.ts --bail` proves language-first selection, matching real artifact records, missing/incompatible states, desktop/mobile order, keyboard use, locale/theme/route preservation and lazy comparison.
- `bun run benchmarks -- --check` proves the local entry and verifies the same evidence manifest consumed by the static Docs route.
- workflow env uses runner.temp only from supported step-level contexts; actionlint or equivalent workflow validation passes
- bun run validate exits 0
- a pushed fix starts the benchmark refresh job instead of failing before job allocation
- A paths step emits RUNNER_TEMP evidence/previous paths once; restore, refresh, verify and artifact-retention steps consume those outputs, and no runner.temp is evaluated at job level.
- bun run validate and YAML workflow structure checks pass.
- A hosted run for the landed fix completes Refresh, offline Verify, and artifact retention successfully; the retained artifact verifies against the same manifest and raw sample receipts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T07:34:54.255Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-b2fa9836-all/work"}
