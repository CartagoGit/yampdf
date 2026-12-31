---
id: x-22d85a67
title: "Bound local PDF reads before browser allocation in Docs and Preview"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:47:36.550Z
shipped-in:
  - "dd79d25b0f2f"
---

# x-22d85a67 — Bound local PDF reads before browser allocation in Docs and Preview

## goal

Use the same per-document limit in both browser readers and the inspection worker before allocating buffers.

## why

December 31 audit Y14 found the Docs reader fully materializes an unchecked file. The CLI studio does the same.

## non-goals

- Do not change streamed file merge limits or native paths.

## slices

- global_gate: none

### S1 — Reject empty and oversized files before reading them
- **Status**: done
- **DependsOn**: [x-f494456f]
- **Files**: `apps/docs/src/client/reader.ui.ts`, `apps/preview/src/client/local-pdf-open.ui.ts`, `apps/preview/src/browser/inspect.worker.ts`, `new:apps/preview/src/browser/local-pdf-file.service.ts`, `apps/docs/tests/reader.spec.ts`
- **Gate**: type
- **Decisions**: Share the browser operation budget and reject unsupported file sizes before reading bytes, checking for a changed byte count after the read.
- acceptance:
  - "Exercise the compiled readers with bun test apps/docs/tests/reader.spec.ts and verify no oversized read occurs."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `dd79d25b0f2f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at dd79d25b0f2f, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) The compiled reader suite passed all 5 tests; its local reader test verifies oversized and invalid sizes reject before arrayBuffer and detects a changed byte c… (2) bun run typecheck and bun run validate exited 0. — bun test apps/docs/tests/reader.spec.ts ran with the managed YAMPDF_HOME and YAMPDF_CHROME paths: 5 pass, 0 fail, 80 assertions. Typecheck and validate exited 0.

## acceptance

- Exercise the compiled readers with bun test apps/docs/tests/reader.spec.ts and verify no oversized read occurs.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":155067,"agent":"gpt-6.3-astra","at":"2026-12-31T07:47:43.024Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-22d85a67-all/reader-budget","wallMs":155067}
