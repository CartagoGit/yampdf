---
id: r-b6586756
title: "The repository's structure says what each thing is: apps, libraries, tools"
kind: refactor
status: in-progress
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T22:17:34.387Z
shipped-in:
  - "e21ecd613f74a6a31d4ebf8de40a8db2e4b275c4"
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

### S2 — The gate enforces the layout
- **Status**: pending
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

### S3 — libs/ holds the shared libraries
- **Status**: pending
- **Files**: `apps/preview/src/server/draft-render.service.ts`, `apps/preview/src/server/draft-render.worker.ts`, `apps/preview/src/server/preview-pdf.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/image-evidence.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/projection.spec.ts`, `new:libs/native/native.helper.ts`, `new:libs/native/qpdf.helper.ts`, `new:libs/native/worker.helper.ts`, `tools/scripts/rust/fixtures.script.ts`, `new:tools/scripts/rust/native-auxiliary-monitor.script.ts`, `tools/scripts/rust/native.helper.spec.ts`, `del:tools/scripts/rust/native.helper.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `del:tools/scripts/rust/qpdf.helper.ts`, `del:tools/scripts/rust/worker.helper.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: Place native, qpdf and worker helpers under libs/native, preserve their behavior and product-root resolution, and keep the auxiliary executable entry point under tools. The Preview can invoke that tool and imports functions only from the shared library. Remove the temporary validation exception.
- acceptance:
  - "The app imports no module under tools, and validation rejects a synthetic app-to-tool import."
  - "Native and Preview auxiliary tests prove framed results, deadlines, child cleanup and exact diagnostics through the shared library and the thin monitor tool."
  - "Native fixtures, PDF parity and TypeScript validation run after the paths move."

### S4 — apps/yampdf/ is the app of the repo
- **Status**: pending
- **DependsOn**: [S3]
- **Files**: `new:apps/yampdf/CHANGELOG.md`, `new:apps/yampdf/package.json`, `new:apps/yampdf/src/host.service.ts`, `new:apps/yampdf/src/yampdf.script.ts`, `new:apps/yampdf/tests/host.spec.ts`, `bun.lock`, `docs/versioning.md`, `package.json`, `releases/compatibility.json`, `releases/components.json`
- **Gate**: type
- **Decisions**: The explicitly launched trusted local script runner calls the public TypeScript render, save and inspect APIs. It retains caller-relative paths and writes output only after successful inspection. Its workspace is private and the shared release registry records a Git-only runner version. The certification workflow is owned by x-b9199d6f and covers the runner in the existing bindings job.
- acceptance:
  - "`bun test apps/yampdf/tests/ --bail` proves that `bun run yampdf -- render` renders a real core-inspected A5 document and that failed scripts preserve existing or missing output paths."
  - "`bun install --frozen-lockfile` resolves apps and libraries. A temporary synthetic library package participates in the lockfile and `bun run typecheck` reports a deliberate incompatible assignment in that library."
  - "`bun run validate` confirms the private runner is versioned by the shared registry and compatibility manifest and docs/versioning.md names it."
  - "`bun tools/scripts/ci/workflows.script.ts` proves the runner-only binding job and native shared helper consumer selection via the separate CI owner."

### S5 — The structure is written down where a reader looks first
- **Status**: pending
- **Files**: `README.md`, `docs/planning/02-architecture.md`
- **Gate**: type
- **Decisions**: The README states the layout in one short block: what an application is, what a library is, what a utility is, where the core and the adapters live, and what a new app has to bring, so the next app - an extension, a local host - is a copy of the pattern and not a decision. The architecture document shows the same map, so the two cannot drift: the README says what it is, the architecture says where it lives. No new document is created: the layout is stated where the reader already goes.
- acceptance:
  - "`grep -n 'apps/' README.md` shows the README stating the layout (an application under apps/, a library under libs/, a utility under tools/) and what a new app has to bring"
  - "`grep -n 'apps/' docs/planning/02-architecture.md` shows the architecture document with the same map, so the README and the architecture agree on where each thing lives"
  - "`bun run validate` exits 0 and the three statements name the same folders: the README, the architecture document and the policy agree (the gate compares them)"

## acceptance

- `grep -n 'apps/' docs/delendai/PROJECT-POLICY.md` shows the policy stating the three categories (an application under apps/, a library under libs/, a utility under tools/) and says that core/ and bindings/ stay at the top because they are the published libraries
- `grep -n 'libs/' docs/delendai/PROJECT-POLICY.md` shows the policy stating what a library is (it has no command of its own) and where the shared code goes
- `grep -n 'NEW app' docs/delendai/PROJECT-POLICY.md` shows the policy stating what a NEW app has to bring (a folder under apps/, a manifest named @yampdf/<name>, its own tests), so the next app - an extension, a local host - is a copy of the pattern and not a decision
- `bun run validate` exits 0 and the gate REJECTS a library under libs/ that carries a *.script.ts command (the negative proof: the file is added, the gate fails with the library named, the file is removed and the gate passes again)
- `bun run validate` exits 0 and the gate REJECTS a folder under apps/ without a manifest whose name starts with @yampdf/ (the negative proof: the folder is created empty, the gate fails naming it, the folder is removed and the gate passes again)
- `bun run validate` exits 0 and a NEW app needs no change to the rules: a folder under apps/ with a manifest named @yampdf/<name> and its own tests is accepted (the proof: the folder is created, the gate passes, the folder is removed and the tree is clean again)
- `bun run validate` exits 0 and the gate still accepts the repository as it is today (no false positive: the preview's manifest, the core and the bindings are all read correctly)
- `bun run validate` exits 0 after S3 moves the native helper, the temporary native-helper exception text is absent from tools/scripts/validate/validate.script.ts, and a synthetic app-to-tools import fails absolutely (the negative proof names the app and imported tool, the synthetic file is removed, and the gate passes again)
- The app imports no module under tools, and validation rejects a synthetic app-to-tool import.
- Native and Preview auxiliary tests prove framed results, deadlines, child cleanup and exact diagnostics through the shared library and the thin monitor tool.
- Native fixtures, PDF parity and TypeScript validation run after the paths move.
- `bun test apps/yampdf/tests/ --bail` proves that `bun run yampdf -- render` renders a real core-inspected A5 document and that failed scripts preserve existing or missing output paths.
- `bun install --frozen-lockfile` resolves apps and libraries. A temporary synthetic library package participates in the lockfile and `bun run typecheck` reports a deliberate incompatible assignment in that library.
- `bun run validate` confirms the private runner is versioned by the shared registry and compatibility manifest and docs/versioning.md names it.
- `bun tools/scripts/ci/workflows.script.ts` proves the runner-only binding job and native shared helper consumer selection via the separate CI owner.
- `grep -n 'apps/' README.md` shows the README stating the layout (an application under apps/, a library under libs/, a utility under tools/) and what a new app has to bring
- `grep -n 'apps/' docs/planning/02-architecture.md` shows the architecture document with the same map, so the README and the architecture agree on where each thing lives
- `bun run validate` exits 0 and the three statements name the same folders: the README, the architecture document and the policy agree (the gate compares them)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-06T22:17:38.523Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/r-b6586756-all/the-structure-says-what-each-thing-is"}
