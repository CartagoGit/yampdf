---
id: x-173ec97d
title: "Run the JavaScript gallery with the documented Node.js runtime"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T04:08:48.725Z
shipped-in:
  - "be0c1125f614a8e93d2a313946c13f3d4da80310"
---

# x-173ec97d — Run the JavaScript gallery with the documented Node.js runtime

## goal

Show the measured Node.js runtime for each JavaScript program and keep Bun for TypeScript.

## why

The gallery currently renders JavaScript outputs with Bun while the walkthrough tells users to run Node.js.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Execute JavaScript against the Node ESM bundle in the isolated gallery workspace
- **Status**: done
- **DependsOn**: [f-e99c9b81]
- **Files**: `apps/docs/src/data/playground-output.service.ts`, `tools/scripts/docs/playground-output.script.ts`, `tools/scripts/docs/playground-output.spec.ts`, `apps/docs/src/server/build.script.ts`, `tools/scripts/package/build-ts-binding.script.ts`, `new:tools/scripts/package/ts-bundle.service.ts`
- **Gate**: type
- **Decisions**: Reuse the checksum-verified corpus and existing native worker. Verify the SDK source, component version, produced bytes and thumbnail of each record.
- acceptance:
  - "Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `c94eef051514`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at be0c1125f614, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Playground verification passed for JS on Node 22.24.0 and TS on Bun 1.4.3 with 116 outputs. (2) Bun typecheck and validate both exited 0; 26 shared tests passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: playground-peer/logs/common-tests.log plus verified local gates on e10a5da41

## acceptance

- Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":111242,"agent":"gpt-6.3-astra","at":"2026-12-31T04:08:54.821Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-173ec97d-all/gallery-node","wallMs":1926242}
