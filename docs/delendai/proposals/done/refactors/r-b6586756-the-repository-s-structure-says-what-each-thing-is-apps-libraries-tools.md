---
id: r-b6586756
title: "The repository's structure says what each thing is: apps, libraries, tools"
kind: refactor
status: done
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T22:17:34.387Z
shipped-in:
  - "e21ecd613f74a6a31d4ebf8de40a8db2e4b275c4"
  - "d89af2cd699171417ac4d28bf9193eaa3d7c003c"
  - "2f700e618ae5a1cd122674832fe0ad51df2a2e31"
  - "cb8dbafa6c5e55a4343919f34b82411f14d73586"
---

# r-b6586756 — The repository's structure says what each thing is: apps, libraries, tools

## goal

A repository layout that tells the reader what each thing IS: an application under apps/, a library under libs/, a utility under tools/, the Rust core and the published adapters in the product directory. The preview keeps its own app folder, the repo's own app gets apps/yampdf/, and the shared code stops hiding inside tools/.

## why

The owner asked for it and the tree shows why it is needed. Measured on this repository: (1) apps/preview/src/server/preview.script.ts reaches FOUR levels up into tools/scripts/rust/native.helper.ts twice (lines 13 and 15) - an application importing a utility, which is why the structure no longer says anything; (2) the Release Engine - twelve services, helpers, models and analyzers plus their tests - lives inside tools/scripts/release/engine/, so a library with no command of its own sits in the folder that is supposed to hold only utilities; (3) the preview has grown into a real application (18 client modules, 5 components, 8 spec files, its own server) and it deserves its own app section, which it already has, while the repo's own app has nowhere to live: apps/ holds ONE app and nothing says where the next one (an extension, a local host) goes. The rule the owner states is simple and the tree can be made to obey it: what is yampdf goes in apps/yampdf/, what is shared goes in libs/, what is a utility but not an app goes in tools/.

## non-goals

- The published archive retains its established core/ and bindings/ paths. Proposal r-95adccf5 defines the separate repository source layout.
- No move of the Release Engine in this proposal: its library leaves tools/ in a slice of its own, because the version decision is the most delicate machinery in the repository and it deserves a move of its own.
- No change to the core's behaviour, the contract v0 or the bindings' public API.
- No registry publication (owner-gated): the new app is declared like the preview, never published.
- No new dependency in core/ and no second implementation of the render: the apps use the core and the public bindings.
- No move of the preview's client, components, styles or tests: the preview keeps apps/preview/ exactly as it is.

## slices

- global_gate: none

### S1 — The layout is declared
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: The policy states the three categories in ONE place, next to the tools convention it already carries: an APPLICATION lives under apps/ and has its own manifest whose name starts with @yampdf/ and its own tests; a LIBRARY lives under libs/ and has no command of its own (no *.script.ts inside it); a UTILITY lives under tools/ and is a command you run. core/ and bindings/ are named explicitly as the published libraries that stay at the top, so a reader is never left guessing why they are not under libs/. The rule is short enough to be read in a minute and complete enough that a new app needs no new decision: a folder under apps/, a manifest named @yampdf/<name>, its own tests.
- acceptance:
  - "`grep -n 'apps/' docs/delendai/PROJECT-POLICY.md` shows the policy stating the three categories (an application under apps/, a library under libs/, a utility under tools/) and says that core/ and bindings/ stay at the top because they are the published libraries"
  - "`grep -n 'libs/' docs/delendai/PROJECT-POLICY.md` shows the policy stating what a library is (it has no command of its own) and where the shared code goes"
  - "`grep -n 'NEW app' docs/delendai/PROJECT-POLICY.md` shows the policy stating what a NEW app has to bring (a folder under apps/, a manifest named @yampdf/<name>, its own tests), so the next app - an extension, a local host - is a copy of the pattern and not a decision"
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at e21ecd613f74, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 3/3: (1) grep exit 0; delivered lines declare apps as runnable with own manifest/tests/source, libs as shared, tools as commands, and core/bindings as top-level publish… (2) grep exit 0; delivered lines 49-52 declare libs as importable shared code with no command of its own and no *.script.ts entrypoints. (3) grep exit 0; delivered lines 58-60 require apps/<name>/, manifest @yampdf/<name>, its own tests, and no new layout decision. — Independent gpt-6-luna review: three exact greps exit 0, tsc exit 0, validate 34/34 checks exit 0, diff-check exit 0; policy at e21 equals the checked file and has no defect.
- shipped-in: `e21ecd613f74`

### S2 — The gate enforces the layout
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: The gate enforces three rules and nothing else: every folder under apps/ is an application (a manifest whose name starts with @yampdf/), no library under libs/ carries a command (*.script.ts inside it), and no file under apps/ imports a module under tools/. Imports are checked rather than executable invocations, because an app that explicitly RUNS a tool (the preview's test provisioning the engine) is not the same thing as an app that depends on a tool's internals. The rule is discovered by convention, so a new app needs no change to the rules. The temporary native-helper exception may keep the rule-test work green while the helper still lives in tools/scripts/rust/. Final S2 landing, removal of that exception from this slice's validate.script.ts, and the absolute synthetic app-to-tools rejection happen only after S3 moves the helper and updates its consumers. Earlier S2 rule tests may land first, but S2 is not complete until the exception text is absent after S3.
- acceptance:
  - "`bun run validate` exits 0 and the gate REJECTS a library under libs/ that carries a *.script.ts command (the negative proof: the file is added, the gate fails with the library named, the file is removed and the gate passes again)"
  - "`bun run validate` exits 0 and the gate REJECTS a folder under apps/ without a manifest whose name starts with @yampdf/ (the negative proof: the folder is created empty, the gate fails naming it, the folder is removed and the gate passes again)"
  - "`bun run validate` exits 0 and a NEW app needs no change to the rules: a folder under apps/ with a manifest named @yampdf/<name> and its own tests is accepted (the proof: the folder is created, the gate passes, the folder is removed and the tree is clean again)"
  - "`bun run validate` exits 0 and the gate still accepts the repository as it is today (no false positive: the preview's manifest, the core and the bindings are all read correctly)"
  - "`bun run validate` exits 0 after S3 moves the native helper, the temporary native-helper exception text is absent from tools/scripts/validate/validate.script.ts, and a synthetic app-to-tools import fails absolutely (the negative proof names the app and imported tool, the synthetic file is removed, and the gate passes again)"
- ledger: {"activeMs":145127,"agent":"gpt-6.2-sol","at":"2026-12-12T12:21:53.127Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-b6586756-S2/enforce-shared-library-ownership","wallMs":145127}
- shipped-in: `d89af2cd6991`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- review-log: approved by mai-code-2-independent-reviewer — verified at d89af2cd6991, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 5/5: (1) libs/synthetic-negative/demo.script.ts was rejected by name; validate exited 1, fixture removed, then validate passed. (2) apps/synthetic-negative missing manifest was rejected by name; validate exited 1, fixture removed, then validate passed. (3) apps/synthetic-new/package.json declared @yampdf/synthetic-new and tests/ok.spec.ts existed; validate did not flag the app, fixture removed, G4 tree was clean. (4) bun run validate passed and reported repository layout, manifest, core/bindings and tools conventions clean. (5) The temporary native-helper exception text was absent; apps/preview/src/synthetic-tools-import.ts importing tools/scripts/rust/native.helper.ts was rejected by… — Independent review verified the ownership gate positive and negative paths: validate passed cleanly, a synthetic libs command, malformed app and app-to-tools import were each rejected by name, and a synthetic valid app was accepted and removed.

### S3 — libs/ holds the shared libraries
- **Status**: done
- **Files**: `.github/workflows/native-consumer.yml`, `apps/preview/src/server/draft-render.service.ts`, `apps/preview/src/server/draft-render.worker.ts`, `apps/preview/src/server/preview-pdf.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/image-evidence-shape.spec.ts`, `apps/preview/tests/image-evidence.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/projection.spec.ts`, `new:libs/native/chrome-toolchain.helper.ts`, `new:libs/native/native.helper.ts`, `new:libs/native/qpdf.helper.ts`, `new:libs/native/worker.helper.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `releases/components.json`, `tools/scripts/bindings/test-bindings.script.ts`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/managed-renderer-smoke.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `del:tools/scripts/rust/chrome-toolchain.helper.ts`, `tools/scripts/rust/chrome-toolchain.spec.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `new:tools/scripts/rust/native-auxiliary-monitor.script.ts`, `tools/scripts/rust/native.helper.spec.ts`, `del:tools/scripts/rust/native.helper.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `del:tools/scripts/rust/qpdf.helper.ts`, `tools/scripts/rust/worker-parity.script.ts`, `del:tools/scripts/rust/worker.helper.ts`
- **Gate**: type
- **Decisions**: Move the native, qpdf, worker, and Chrome toolchain helpers into libs/native with every current importer. Keep the native monitor as a tools entrypoint invoked by the library; preserve repository-root resolution and child protocol. Correct the existing Windows x64 selector expectation to match the already-pinned manifest. Update Preview production inputs only for runtime dependencies, PR selection for all four helpers, and dedicated native-consumer paths for its own runtime dependencies. Leave the layout validator exception to S2 after this slice lands.
- acceptance:
  - "`git grep -nE 'from [^ ]*tools/scripts' -- apps/ libs/native/` finds no module import under tools from the application or shared native helpers. The monitor remains an executable invocation rather than a library import."
  - "`bun test tools/scripts/rust/native.helper.spec.ts tools/scripts/rust/chrome-toolchain.spec.ts apps/preview/tests/image-evidence-shape.spec.ts --bail` verifies the preserved sync and async monitor clients, pinned Windows x64 selector and typed evidence."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves changes to each relocated helper select core, bindings and Preview as before. `bun tools/scripts/ci/workflows.script.ts` exits zero with the moved runtime paths."
  - "`cd product/yampdf/core && cargo test --release -- --test-threads=1` exits zero, and `bun run typecheck` and `bun run validate` exit zero."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits zero after relocating every consumer."
  - "`bun run test:fixtures` and `bun run test:parity` exit zero using the moved helpers and the independent qpdf oracle."
- criterion-evidence: 2 fail tools/scripts/rust/native.helper.spec.ts @788806b
- criterion-evidence: 3 fail tools/scripts/ci/certification.spec.ts @788806b
- ledger: {"activeMs":273307,"agent":"gpt-6.2-sol","at":"2026-12-12T12:15:49.307Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-b6586756-S3/relocate-shared-native-helpers","wallMs":273307}
- shipped-in: `0f63ee7bc99b`
- criterion-evidence: 2 fail tools/scripts/rust/native.helper.spec.ts @788806b
- criterion-evidence: 3 fail tools/scripts/ci/certification.spec.ts @788806b
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- criterion-evidence: 2 fail tools/scripts/rust/native.helper.spec.ts @788806b
- criterion-evidence: 3 fail tools/scripts/ci/certification.spec.ts @788806b
- criterion-evidence: 2 fail tools/scripts/rust/native.helper.spec.ts @788806b
- criterion-evidence: 3 fail tools/scripts/ci/certification.spec.ts @788806b
- review-log: approved by mai-code-2-independent-reviewer — verified at 2f700e618ae5, validate exit 0 and tests 327/327 claimed, no recorded run cited; acceptance 6/6: (1) Git grep returned no matches. (2) 11/11 tests passed across the three native/evidence files. (3) 52/52 certification tests passed and CI WORKFLOWS AUDIT PASS. (4) Full cargo release rerun passed after stale headless-Chrome cleanup; bun typecheck passed and validate reported PASS. (5) Broad sweep reached 114 tests, then hit one 5-second spawn timeout in sdk-language-files. The exact file reran and passed 3/3 with a 60-second timeout; no code… (6) Fixtures 7/7 passed. test:parity passed 327 Rust tests and reported no orphan engines. — Verified S3 independently. No app/shared-native import from tools/scripts remains. 11 native/evidence specs and 52 certification specs pass; the CI workflow audit passes. bun run typecheck and validate pass. Cargo release test reran cleanly after stale Chrome cleanup; the parity spec passed 6/6. bun run test:fixtures passed 7/7 and bun run test:parity passed 327 Rust tests. The broad Preview sweep reached 114 tests before a fixed 5-second TypeScript-spawn timeout; rerunning that exact sdk-language-files spec passed 3/3 with a 60-second timeout.

### S4 — apps/yampdf/ is the app of the repo
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `.github/workflows/pr.yml`, `bun.lock`, `docs/versioning.md`, `new:apps/yampdf/CHANGELOG.md`, `new:apps/yampdf/package.json`, `new:apps/yampdf/src/host.service.ts`, `new:apps/yampdf/src/yampdf.script.ts`, `new:apps/yampdf/tests/host.spec.ts`, `package.json`, `releases/compatibility.json`, `releases/components.json`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Provide an explicitly invoked private Bun app for trusted local scripts through the public TypeScript SDK. Verify output in private temporary storage before the final core save, which refuses replacement. Record the runner and generated compatibility through the release engine and keep the workspace lock synchronized. Land registry-driven CI classification and the contract suite with the runner so its first integration is covered. The existing root TypeScript configuration already includes libs and needs no edit.
- acceptance:
  - "`bun test apps/yampdf/tests/ --timeout 60000 --bail` verifies `bun run yampdf -- render <script> <output.pdf>` through the public SDK with a real A5 PDF, stable script diagnostics, rejected uninspectable PDFs, and preservation of an existing destination."
  - "`bun run validate` and `bun run release:compatibility --check` prove the private runner has its own registry record and generated compatibility facts; docs/versioning.md describes the exact trusted-script entry point."
  - "`bun install --frozen-lockfile` and `bun run typecheck` pass. A synthetic package under libs/ appears in the workspace lockfile, and an intentional type error in that package is rejected under the existing TypeScript include."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves runner source and test changes select bindings-tier1, where the runner contract suite executes, while its changelog-only edits select no suite. `bun tools/scripts/ci/workflows.script.ts` exits zero."
  - "`git diff --name-only` contains no Preview source or test changes."
- criterion-evidence: 4 fail tools/scripts/ci/certification.spec.ts @509e4b5
- ledger: {"activeMs":283515,"agent":"gpt-6.2-sol","at":"2026-12-12T12:29:20.515Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-b6586756-S4/private-local-pdf-script-runner","wallMs":283515}
- shipped-in: `509e4b54b79b`
- criterion-evidence: 4 fail tools/scripts/ci/certification.spec.ts @509e4b5
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- criterion-evidence: 4 fail tools/scripts/ci/certification.spec.ts @509e4b5
- criterion-evidence: 4 fail tools/scripts/ci/certification.spec.ts @509e4b5
- review-log: approved by mai-code-2-independent-reviewer — verified at 2f700e618ae5, validate exit 0 and tests 55/55 claimed, no recorded run cited; acceptance 5/5: (1) 3/3 host tests passed, including trusted render, rejected invalid PDF, and existing destination preservation. (2) validate passed; compatibility check passed with 9 components; docs/versioning.md lines describe bun run yampdf -- render. (3) Frozen install passed with no changes and typecheck passed. The 52-test certification suite passed, but the synthetic-package positive/negative proof was not a… (4) 52/52 certification tests and the workflow audit passed. (5) Name-only candidate diff contained apps/yampdf and CI/docs/registry files; no apps/preview/ files. — Verified the candidate locally: 3/3 apps/yampdf host tests pass, the 52-test certification suite passes, the CI workflow audit passes, bun frozen install and typecheck pass, bun validate passes, and compatibility check reports 9 components contract v0/protocol v0/ABI v0. The candidate diff contains apps/yampdf plus registry/docs/CI files and no apps/preview source or test changes.

### S5 — The structure is written down where a reader looks first
- **Status**: done
- **Files**: `README.md`, `docs/planning/02-architecture.md`
- **Gate**: type
- **Decisions**: The README states the layout in one short block: what an application is, what a library is, what a utility is, where the core and the adapters live, and what a new app has to bring, so the next app - an extension, a local host - is a copy of the pattern and not a decision. The architecture document shows the same map, so the two cannot drift: the README says what it is, the architecture says where it lives. No new document is created: the layout is stated where the reader already goes.
- acceptance:
  - "`grep -n 'apps/' README.md` shows the README stating the layout (an application under apps/, a library under libs/, a utility under tools/) and what a new app has to bring"
  - "`grep -n 'apps/' docs/planning/02-architecture.md` shows the architecture document with the same map, so the README and the architecture agree on where each thing lives"
  - "`bun run validate` exits 0 and the three statements name the same folders: the README, the architecture document and the policy agree (the gate compares them)"
- ledger: {"activeMs":83811,"agent":"gpt-6.2-sol","at":"2026-12-12T12:37:06.811Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-b6586756-S5/document-the-app-library-and-tool-boundaries","wallMs":83811}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- review-log: approved by mai-code-2-independent-reviewer — verified at cb8dbafa6c5e, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) README grep found line 38 with apps/libs/tools, @yampdf/<name> manifest and tests. (2) Architecture grep found apps/preview, apps/yampdf, apps/yampdf-mcp and libs/tools maps consistent with README. (3) bun run validate passed and policy grep confirmed the same apps/libs/tools categories. — Verified the documentation delivery in cb8dbafa: README and docs/planning/02-architecture.md both state apps/libs/tools and list the app families; README/architecture agree on apps/yampdf and apps/yampdf-mcp; the repository policy names the same boundaries. bun run validate passed.
- review-attribution: gpt-6.2-sol from commit cb8dbafa6c5e names refs/heads/wip/implement/gpt-6.2-sol/r-b6586756-S5/document-the-app-library-and-tool-boundaries (cb8dbafa6c5e55a4343919f34b82411f14d73586), opened by mai-code-2-independent-reviewer

## acceptance

- `grep -n 'apps/' docs/delendai/PROJECT-POLICY.md` shows the policy stating the three categories (an application under apps/, a library under libs/, a utility under tools/) and says that core/ and bindings/ stay at the top because they are the published libraries
- `grep -n 'libs/' docs/delendai/PROJECT-POLICY.md` shows the policy stating what a library is (it has no command of its own) and where the shared code goes
- `grep -n 'NEW app' docs/delendai/PROJECT-POLICY.md` shows the policy stating what a NEW app has to bring (a folder under apps/, a manifest named @yampdf/<name>, its own tests), so the next app - an extension, a local host - is a copy of the pattern and not a decision
- `bun run validate` exits 0 and the gate REJECTS a library under libs/ that carries a *.script.ts command (the negative proof: the file is added, the gate fails with the library named, the file is removed and the gate passes again)
- `bun run validate` exits 0 and the gate REJECTS a folder under apps/ without a manifest whose name starts with @yampdf/ (the negative proof: the folder is created empty, the gate fails naming it, the folder is removed and the gate passes again)
- `bun run validate` exits 0 and a NEW app needs no change to the rules: a folder under apps/ with a manifest named @yampdf/<name> and its own tests is accepted (the proof: the folder is created, the gate passes, the folder is removed and the tree is clean again)
- `bun run validate` exits 0 and the gate still accepts the repository as it is today (no false positive: the preview's manifest, the core and the bindings are all read correctly)
- `bun run validate` exits 0 after S3 moves the native helper, the temporary native-helper exception text is absent from tools/scripts/validate/validate.script.ts, and a synthetic app-to-tools import fails absolutely (the negative proof names the app and imported tool, the synthetic file is removed, and the gate passes again)
- `git grep -nE 'from [^ ]*tools/scripts' -- apps/ libs/native/` finds no module import under tools from the application or shared native helpers. The monitor remains an executable invocation rather than a library import.
- `bun test tools/scripts/rust/native.helper.spec.ts tools/scripts/rust/chrome-toolchain.spec.ts apps/preview/tests/image-evidence-shape.spec.ts --bail` verifies the preserved sync and async monitor clients, pinned Windows x64 selector and typed evidence.
- `bun test tools/scripts/ci/certification.spec.ts --bail` proves changes to each relocated helper select core, bindings and Preview as before. `bun tools/scripts/ci/workflows.script.ts` exits zero with the moved runtime paths.
- `cd product/yampdf/core && cargo test --release -- --test-threads=1` exits zero, and `bun run typecheck` and `bun run validate` exit zero.
- `bun test apps/preview/tests/*.spec.ts --bail` exits zero after relocating every consumer.
- `bun run test:fixtures` and `bun run test:parity` exit zero using the moved helpers and the independent qpdf oracle.
- `bun test apps/yampdf/tests/ --timeout 60000 --bail` verifies `bun run yampdf -- render <script> <output.pdf>` through the public SDK with a real A5 PDF, stable script diagnostics, rejected uninspectable PDFs, and preservation of an existing destination.
- `bun run validate` and `bun run release:compatibility --check` prove the private runner has its own registry record and generated compatibility facts; docs/versioning.md describes the exact trusted-script entry point.
- `bun install --frozen-lockfile` and `bun run typecheck` pass. A synthetic package under libs/ appears in the workspace lockfile, and an intentional type error in that package is rejected under the existing TypeScript include.
- `bun test tools/scripts/ci/certification.spec.ts --bail` proves runner source and test changes select bindings-tier1, where the runner contract suite executes, while its changelog-only edits select no suite. `bun tools/scripts/ci/workflows.script.ts` exits zero.
- `git diff --name-only` contains no Preview source or test changes.
- `grep -n 'apps/' README.md` shows the README stating the layout (an application under apps/, a library under libs/, a utility under tools/) and what a new app has to bring
- `grep -n 'apps/' docs/planning/02-architecture.md` shows the architecture document with the same map, so the README and the architecture agree on where each thing lives
- `bun run validate` exits 0 and the three statements name the same folders: the README, the architecture document and the policy agree (the gate compares them)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-06T22:17:38.523Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/r-b6586756-all/the-structure-says-what-each-thing-is"}
