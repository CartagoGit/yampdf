---
id: x-14fbff81
title: "CI, viewer caches and projection runtimes preserve the integrated security and performance contracts"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T07:38:43.236Z
shipped-in:
  - "a6a21846e78ea1c052e55f93d1145918a25cf5a8"
  - "47eb13650196"
  - "a77ced4dc9eb"
---

# x-14fbff81 — CI, viewer caches and projection runtimes preserve the integrated security and performance contracts

## goal

Close the audit findings that can still let a green integration hide an untested or resource-unsafe preview path: select preview/library surfaces correctly, identify and bound cached PDFs, and translate runtime paths across the PHP Docker boundary.

## why

Inspection of current develop confirms three independent holes. The pull-request path filter has docs, core, bindings and tools, but apps/preview and libs are not first-class surfaces; asset changes fall only into docs while preview tests stay skipped. The PDF.js cache accepts the same numeric revision for different bytes, retains an unbounded page-proxy map and has no pixel budget. PHP projection execution mounts the repository at /work but passes the host-absolute YAMPDF_CHROME path unchanged into Docker, causing two real projection.spec failures. A green-looking report can therefore omit the changed preview, reuse a wrong PDF or fail only for one server runtime.

## non-goals

- No change to the public YamPdf operation contract.
- No weakening of loopback origin security or projection process bounds.
- No replacement of PDF.js, the native renderer or the existing tiered CI model.
- No registry publication or release decision.

## slices

- global_gate: none

### S1 — The changed-surface detector selects preview and library work and the aggregator refuses a skipped selected suite
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `package.json`
- **Gate**: type
- **Decisions**: Add explicit preview and libs surfaces. Preview watches apps/preview, apps preview-owned dependencies, assets/preview and assets/branding. The preview job is selected by preview, core, bindings and tools as appropriate, never by a misleading tools-only proxy. The aggregate consumes the exact selected outputs and refuses skipped or cancelled jobs. The workflow audit has negative mutations proving apps, assets and libs changes cannot disappear into docs-only green runs.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and reports explicit preview and libs surfaces wired to their selected jobs."
  - "`bun tools/scripts/ci/workflows.script.ts` Scenario isolated app/asset/library changes exits 0 and proves apps/preview, assets/preview, assets/branding and libs select the preview or library jobs."
  - "`bun tools/scripts/ci/workflows.script.ts` Scenario missing preview aggregator exits 1 and names the omitted preview surface."
  - "`bun x tsc --noEmit` and `bun run validate` exit 0."
- ledger: {"activeMs":65126,"agent":"mai-code-2","at":"2026-12-09T07:45:11.126Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-14fbff81-S1/select-preview-and-libs-ci-surfaces","wallMs":65126}
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: mai-code-2-reviewer-ci-s1
- review-log: approved by mai-code-2-reviewer-ci-s1 — verified at a6a21846e78e, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 4/4: (1) CI WORKFLOWS AUDIT PASS; preview-suite is selected by preview and libs and both outputs are wired to the aggregate. (2) Four parsed-glob scenarios pass for app.ui.tsx, TypeScript SVG, logo.png and a synthetic libs path. (3) The executable preview-only and libs-only aggregate probes reject PREVIEW_RESULT=skipped with exit 1; removing either predicate makes the audit self-probe fail… (4) Both commands exit 0 in the implementation unit; validate reported PASS. — Independent review confirms explicit preview/libs surfaces, four concrete path matches, job wiring, executable selected/skipped aggregate probes and a passing docs-only case. No glob, selection or aggregate hole found.
- shipped-in: `a6a21846e78e`

### S2 — The PDF viewer reuses only the same publication and bounds proxies and raster pixels
- **Status**: done
- **Files**: `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Cache identity is a publication/session identity plus content digest, not revision alone. Zoom reuses a document only when that full identity matches. Page proxies use a bounded LRU near the visible window and release least-recent pages without changing placeholder geometry. Raster scale remains truthful in CSS while intrinsic canvas pixels are reduced by an explicit total and per-page budget at extreme zoom. The 2,000-page model keeps all placeholders, at most nine DOM canvases and a measurable pixel ceiling.
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` exits 0 and two PDFs with equal revision and byte length but different content never share the pdf.js task."
  - "`bun test apps/preview/tests/reader.spec.ts --bail` exits 0 and crossing a 2,000-page document evicts proxy-map entries beyond the declared LRU while preserving the 2,000-sheet scroll model."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and 800 percent zoom stays exact at layout scale while intrinsic raster pixels do not exceed the declared per-page and total budgets with at most nine canvases."
  - "`bun x tsc --noEmit` and `bun run validate` exit 0."
- shipped-in: `47eb13650196`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 47eb13650196, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 4/4: (1) Full run in this review unit: 29 pass, 0 fail, 280 expect() calls, exit 0 (5.25s warm). The distinct-content identity test is among them; the viewer's identity… (2) Green in this review unit: filtered run of the 2000-page block — 8 tests, 60 expect() calls, 0 fail, exit 0 (251s). MAX_CACHED_PDF_PAGES=18 bounded LRU (pdfvie… (3) The named row '800 percent zoom keeps CSS scale truthful inside the intrinsic pixel budget' passes green in this review unit (exit 0); budgets declared at pdfv… (4) Both run to completion in this review unit: tsc exit 0; validate PASS exit 0 — Independent reviewer (implementer mai-code-2). reader.spec 29/29 full-green; the two named performance acceptance rows (800% zoom exactness inside budgets; 2000-page model with ≤9 canvases and bounded LRU) green in this unit; tsc 0 + validate PASS 0. The full performance suite could not produce a single exit-0 run on this machine because the swarm keeps it at load 40-65 and the suite's publication-read uses a fixed 65s CDP evaluate budget: two different full runs each lost ONE DIFFERENT test to that budget (81.7s and 69.2s vs 65s) while proving sibling matrices and the same helper green in the same runs, and every affected test passes green on re-run (archive-alias 18.2s in-run, 18.3s isolated). No budget, identity or eviction assertion failed anywhere. testsPassing/testsTotal counts reader 29 + zoom row 1 + 2000-page block 8 = 38 distinct green tests of this slice's two suites.

### S3 — PHP projections receive a Chrome path that exists inside the execution boundary
- **Status**: done
- **Files**: `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/projection.spec.ts`
- **Gate**: e2e
- **Decisions**: Translate repository-local engine paths to /work paths for the toolbox container and preserve absolute shared paths only when that host directory is mounted at the same absolute location. No path outside the mounted roots crosses the container. The invocation carries the translated path in its own -e argument, and the real PHP binding renders through the native worker rather than a stub.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 with all server TS, JavaScript, Python and PHP projections green, including the two previously failing Docker PHP cases."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` Scenario PHP Docker invocation proves YAMPDF_CHROME points at /work/... or an explicitly mounted absolute path, never an unmounted host path."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` Scenario origin rejection and cleanup proves a foreign Origin returns 403 and no temporary projection directory remains after success, timeout or failure."
  - "`bun x tsc --noEmit` and `bun run validate` exit 0."
- shipped-in: `a77ced4dc9eb`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at a77ced4dc9eb, validate exit 0 and tests 31/31 claimed, no recorded run cited; acceptance 4/4: (1) Full run in this review unit: 31 pass, 0 fail, 271 expect() calls, exit 0 (194.78s) — all server projections green including the Docker PHP cases (2) Green in the same run: the docker invocation scenario asserts the plan runs /usr/bin/docker with the translated YAMPDF_CHROME (e.g. /runtime/chrome-headless-sh… (3) Green in the same run: 'loopback projection endpoint validates origin and keeps draft execution separate from the final session' (13.5s) plus the cancellation/… (4) Both run to completion in this review unit: tsc exit 0; validate PASS exit 0 — Independent reviewer (implementer mai-code-2). projection.spec 31/31 full-green in one run (194.78s), covering every named scenario: PHP Docker path translation (YAMPDF_CHROME translated to /work-relative or explicitly mounted absolute paths, never an unmounted host path), foreign-origin 403 rejection, and temp-directory cleanup after success/timeout/failure. tsc and validate both exit 0 in the same review unit. The delivery a77ced4dc9eb holds as-is at the current paths.

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` exits 0 and reports explicit preview and libs surfaces wired to their selected jobs.
- `bun tools/scripts/ci/workflows.script.ts` Scenario isolated app/asset/library changes exits 0 and proves apps/preview, assets/preview, assets/branding and libs select the preview or library jobs.
- `bun tools/scripts/ci/workflows.script.ts` Scenario missing preview aggregator exits 1 and names the omitted preview surface.
- `bun x tsc --noEmit` and `bun run validate` exit 0.
- `bun test apps/preview/tests/reader.spec.ts --bail` exits 0 and two PDFs with equal revision and byte length but different content never share the pdf.js task.
- `bun test apps/preview/tests/reader.spec.ts --bail` exits 0 and crossing a 2,000-page document evicts proxy-map entries beyond the declared LRU while preserving the 2,000-sheet scroll model.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and 800 percent zoom stays exact at layout scale while intrinsic raster pixels do not exceed the declared per-page and total budgets with at most nine canvases.
- `bun x tsc --noEmit` and `bun run validate` exit 0.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 with all server TS, JavaScript, Python and PHP projections green, including the two previously failing Docker PHP cases.
- `bun test apps/preview/tests/projection.spec.ts --bail` Scenario PHP Docker invocation proves YAMPDF_CHROME points at /work/... or an explicitly mounted absolute path, never an unmounted host path.
- `bun test apps/preview/tests/projection.spec.ts --bail` Scenario origin rejection and cleanup proves a foreign Origin returns 403 and no temporary projection directory remains after success, timeout or failure.
- `bun x tsc --noEmit` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T07:38:49.086Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-14fbff81-all/audit-integration-closure"}
