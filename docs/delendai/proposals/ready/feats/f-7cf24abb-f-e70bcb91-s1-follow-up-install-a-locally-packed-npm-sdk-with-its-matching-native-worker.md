---
id: f-7cf24abb
title: "f-e70bcb91 S1 follow-up: Install a locally packed npm SDK with its matching native worker"
kind: feat
status: ready
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S1
---

# f-7cf24abb — f-e70bcb91 S1 follow-up: Install a locally packed npm SDK with its matching native worker

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S1:

- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors.: Ran once from G12; it exited before smoke setup with ENOENT open profiles.json. The worktree search found no profiles.json, and tools/scripts/package/consumer-runtime-smoke.script.ts only reads the named file and defines no fallback or generator.

## why

The review of f-e70bcb91 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Install a locally packed npm SDK with its matching native worker
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `new:libs/native/platform-package.service.ts`, `tools/scripts/package/build-ts-binding.script.ts`, `new:tools/scripts/package/npm-native-pack.script.ts`, `new:tools/scripts/package/npm-native-smoke.script.ts`, `new:tools/scripts/package/npm-native-registry-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.spec.ts`, `tools/scripts/release/engine/compatibility.script.ts`, `new:tools/scripts/release/engine/native_dependencies.service.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors. — proven by tools/scripts/package/consumer-runtime-smoke.spec.ts, tools/scripts/release/engine/tests/compatibility.spec.ts"

## acceptance

- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors.
