---
id: x-d54e2544
title: "Keep Preview final renders cancellable and projection modes equivalent"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:09:23.708Z
shipped-in:
  - "70b1a54e43102b6050645149188dd4f175dd5954"
---

# x-d54e2544 — Keep Preview final renders cancellable and projection modes equivalent

## goal

Keep the Preview server responsive during final rendering and deliver consistent data projection semantics across browser and server runtimes.

## why

The December 12 audit V04 is visible on develop: the final render uses a synchronous native call and does not carry request cancellation through publication. Real Preview adapter probes verify V02 row-to-row mutations and V06 rejection of clear TypeScript annotations under both modes. Existing draft cancellation protects the draft path and stays in use.

## non-goals

- Keep the last committed PDF available during cancellation.
- Keep explicit trust and containment rules for server callbacks.

## slices

- global_gate: none

### S1 — Bind asynchronous final rendering to the publication intent
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `libs/native/native.helper.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Files record reconciled to the paths as they stand: commit e5989dc190a4 relocated the shared native runtime helpers from tools/scripts/rust/ to libs/native/, so native.helper.ts now lives at libs/native/native.helper.ts. The deliveries f0f759613418 and 70b1a54e4310 need no code change — the bounded async transport travels intact; verified green during review at the current paths (performance.spec named rows 4/4; typecheck, validate exit 0).
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --timeout 60000` checks a live health request during final rendering, abort without a late publication and validity of the previous PDF."
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @3628d0e
- ledger: {"activeMs":577623,"agent":"gpt-6.2-sol","at":"2026-12-12T04:15:17.623Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d54e2544-S1/bound-async-final-publication","wallMs":4222623}
- shipped-in: `f0f759613418`
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @3628d0e
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @3628d0e
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @3628d0e
- review-log: approved by glm-5.3-flash — verified at 70b1a54e4310, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 1/1: (1) The slice's named rows pass green in this review unit at its current HEAD, which contains the re-delivery 70b1a54e4310 (the integration merge carrying all thre… — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 70b1a54e4310 is the integration merge carrying all three slices of this proposal; my HEAD contains it and every gate run above executed against that tree. The delivery binds asynchronous final rendering to the publication intent: a separate final intent and deadline over the existing bounded async native transport with its real decoders (Files amended this round for the e5989dc190a4 libs/native relocation), and an abort-state check before staging or advancing the current final — the named rows prove a live health request during final rendering, no late publication after abort, and the previous PDF staying valid and available. Non-goals hold: the last committed PDF remains available during cancellation and server callback trust rules are untouched.

### S2 — Isolate projection rows and normalize actual TypeScript syntax
- **Status**: done
- **Files**: `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/projection.spec.ts`
- **Gate**: e2e
- **Decisions**: Use by-value per-row base snapshots with the same yielded-output contract as the server. Use the existing TypeScript compilation route where execution modes promise TypeScript; plain JavaScript syntax errors remain diagnostics.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/projection.spec.ts --timeout 60000` compares outputs across rows and runtimes with a mutating callback, verifies previous results cannot change and evaluates a correctly annotated TypeScript projection."
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @1296cf3
- ledger: {"activeMs":273874,"agent":"gpt-6.2-sol","at":"2026-12-12T05:19:13.874Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d54e2544-S2/isolate-preview-projection-rows","wallMs":4622874}
- shipped-in: `f57a82dbc807`
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @1296cf3
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @1296cf3
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @1296cf3
- review-log: approved by glm-5.3-flash — verified at 70b1a54e4310, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in this review unit at its current HEAD (contains the re-delivery 70b1a54e4310): 56 pass, 0 fail, 428 expect() calls, exit 0 (72.42s) a… — Independent reviewer (implementer gpt-6.2-sol; the implementing unit's primary model was gpt-6-luna per the ledger). The re-delivery 70b1a54e4310 carries this slice; my HEAD contains it and the declared gate ran against that tree. The delivery isolates projection rows with by-value base snapshots sharing the server's yielded-output contract and routes promised-TypeScript execution through the existing compilation route while plain JavaScript syntax errors stay diagnostics — proven by the 56-test green run across document-state and projection suites. typecheck 0 and validate PASS 0 run in the same unit.

### S3 — Compile browser TypeScript on demand without enlarging Preview startup
- **Status**: done
- **DependsOn**: [S1, S2]
- **Files**: `package.json`, `apps/preview/package.json`, `bun.lock`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/projection.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the guarded loopback projection validation action and pure TypeScript projection compiler. Compile explicit browser TypeScript to JavaScript for execution only in the browser. Preserve original authored TypeScript for editing and export. Reuse existing command and revision ownership for stale compilation responses and keep cancellation distinct from request errors. Load the compiler on demand and keep the client startup bundle free of the compiler. Pin TypeScript once in the root Bun workspace catalog and reference it from the workspace development toolchain and Preview runtime dependency.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/projection.spec.ts --timeout 60000` checks valid annotated browser TS, matching row behavior and diagnostics, no host execution for the compile-only action, original source retained for editing/export, and stale compilation unable to overwrite newer edits."
  - "`bun run typecheck` and `bun run validate` pass. Inspect the built initial Preview client inputs to prove they exclude the TypeScript compiler and retain existing asset and package compatibility."
- shipped-in: `70b1a54e4310`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 70b1a54e4310, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 2/2: (1) At tested source 9981fb43ffc5275e8d7e4c9639d77e0ba75b39b4, archived browser-typescript-test.log records document-state.spec.ts + projection.spec.ts: 56 passed,… (2) Archived receipt for 9981fb43ffc5275e8d7e4c9639d77e0ba75b39b4 marks typecheck, localValidation and frozenLockfile passed. The full publish record for delivered… — Independent S3 review: delivered merge 70b1a54e43102b6050645149188dd4f175dd5954 has the same tree as tested source 9981fb43ffc5275e8d7e4c9639d77e0ba75b39b4 (tree 0cb305c70ac168ad6815b700614a50ad0878c7d6; no diff). The changed file scope matches S3. Compilation stays in the Preview server validation endpoint and dynamically imports TypeScript on demand; the browser receives JavaScript and executes it there. The authored projection remains in DocumentState; buildRepeatJob checks its captured token after asynchronous compilation before constructing the job. Cancellation propagates, and the stale-response regression test confirms old JavaScript cannot replace current source/cache. Exact-source receipt records document-state + projection specs 56/56, 402 expectations, typecheck/validate/frozen lock pass, and initial client bundle 99 inputs with compilerInputs empty. Supplemental warm-engine Chromium run passed 3/3 tests. The earlier no-engine-cache run had two failures because scratch lacked the engine bundle; the warm-cache recorded run passed. No S3 blocker found.

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --timeout 60000` checks a live health request during final rendering, abort without a late publication and validity of the previous PDF.
- `bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/projection.spec.ts --timeout 60000` compares outputs across rows and runtimes with a mutating callback, verifies previous results cannot change and evaluates a correctly annotated TypeScript projection.
- `bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/projection.spec.ts --timeout 60000` checks valid annotated browser TS, matching row behavior and diagnostics, no host execution for the compile-only action, original source retained for editing/export, and stale compilation unable to overwrite newer edits.
- `bun run typecheck` and `bun run validate` pass. Inspect the built initial Preview client inputs to prove they exclude the TypeScript compiler and retain existing asset and package compatibility.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:09:29.273Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-d54e2544-all/work"}
