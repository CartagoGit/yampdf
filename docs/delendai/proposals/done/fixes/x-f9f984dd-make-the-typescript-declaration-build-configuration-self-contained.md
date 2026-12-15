---
id: x-f9f984dd
title: "Make the TypeScript declaration build configuration self-contained"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T06:38:28.754Z
shipped-in:
  - "7f8077587362aa5c86fe5fce1a5c6b843cd3988b"
---

# x-f9f984dd — Make the TypeScript declaration build configuration self-contained

## goal

Make the TypeScript SDK declaration config compile the complete imported source tree from a clean checkout and keep packaging on that same config.

## why

In an exact develop 106b8aff archive with bun install --frozen-lockfile and TypeScript 5.9.3, the package-local config fails on five TS6059 errors because it puts the source root at the binding's src/ while its worker provisioner imports five shared library files. The shipping builder succeeds by overriding rootDir to the repository root, and both public ESM and CommonJS declaration imports pass. The config is consumed by the npm and slim archive builder. Direct compilation should use the same source root.

## non-goals

- Changing public exports, runtime compatibility, SDK dependency support, package versions or published artifacts.
- Replacing declaration hoisting, unrelated private declaration cleanup or changes to shared worker services.

## slices

- global_gate: none

### S1 — Use the same declaration source root for direct compilation and packaging
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/tsconfig.build.json`, `tools/scripts/package/build-ts-binding.script.ts`
- **Gate**: type
- **Decisions**: Declare the repository-relative source root and noEmitOnError in the build config. Direct config emission goes to an ignored scratch directory to keep the raw source hierarchy separate from the published dist. The existing builder overrides only outDir with its temporary staging path and retains package declaration flattening and ESM/CommonJS extension rewriting.
- acceptance:
  - "`bun node_modules/typescript/bin/tsc --project product/yampdf/bindings/ts/tsconfig.build.json` exits zero with a frozen dependency install, includes the imported monorepo sources and leaves the published dist untouched."
  - "`bun tools/scripts/package/build-ts-binding.script.ts` exits zero and produces dist/index.js, dist/index.cjs, dist/worker-provision.js, dist/types/index.d.ts and dist/types/index.d.cts in the original locations."
  - "`bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves existing public ESM and CommonJS imports and declarations remain usable."
- ledger: {"activeMs":509089,"agent":"gpt-6-luna","at":"2026-12-15T06:50:24.089Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-f9f984dd-S1/make-the-typescript-declaration-build","wallMs":509089}
- shipped-in: `316d5bac858f`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7f8077587362, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 3/3: (1) Passed: bun install --frozen-lockfile and the direct tsc command exited 0; emitted declarations include binding plus libs/native and libs/package-downloads und… (2) Passed: the builder exited 0 and the five required files exist under product/yampdf/bindings/ts/dist and product/yampdf/bindings/ts/dist/types. (3) Passed: 4 tests passed, 0 failed, 56 assertions; the suite verified built ESM/CJS entrypoints and declarations on Node 18. — Independent mai-code-2-flash review: frozen install passed; direct tsc passed and emitted ignored scratch declarations including shared monorepo sources; builder passed and produced all five required artifact locations; distribution suite passed 4/4 with 56 assertions; bun run validate passed; local packed consumer matrix passed TypeScript 3.8.3, 5.9.3, 6.0.3, and 7.0.2 plus Node 24.16.0 ESM/CJS imports.

## acceptance

- `bun node_modules/typescript/bin/tsc --project product/yampdf/bindings/ts/tsconfig.build.json` exits zero with a frozen dependency install, includes the imported monorepo sources and leaves the published dist untouched.
- `bun tools/scripts/package/build-ts-binding.script.ts` exits zero and produces dist/index.js, dist/index.cjs, dist/worker-provision.js, dist/types/index.d.ts and dist/types/index.d.cts in the original locations.
- `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves existing public ESM and CommonJS imports and declarations remain usable.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T06:38:41.739Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-f9f984dd-all-G2/ts-declaration-source-root"}
