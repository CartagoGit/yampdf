---
id: x-a0012317
title: "Restore final PDF exports independently of viewer raster scheduling"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T16:25:25.831Z
shipped-in:
  - "caf375583ae144fd7cc18125fd43f7fd07d6790d"
---

# x-a0012317 — Restore final PDF exports independently of viewer raster scheduling

## goal

Restore open and download for the exact committed PDF when leaving the private local reader, including overlapping viewer redraws.

## why

GitHub promotion #86 restored the exact raster but timed out waiting for final export controls. Byte-backed restore ties export admission to one cancelable visualization task.

## non-goals

- No change to upload privacy, PDF bytes, release policy, or final versus draft admission.

## slices

- global_gate: none

### S1 — Restore export from the readmitted final source
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: type
- **Decisions**: Synchronize allowed export links from the restored exact source independently of the first raster. Assert enabled, disabled and enabled across generated, local and restored views and preserve the original bytes and zero writes.
- acceptance:
  - "Run `bun test apps/preview/tests/preview.spec.ts --test-name-pattern=private` to verify the committed publication, export links on return and zero network writes."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `caf375583ae1`
- ledger: {"activeMs":184116,"agent":"gpt-6.2-sol","at":"2026-12-27T16:31:33.116Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a0012317-S1/restore-final-reader-exports","wallMs":184116}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @caf3755
- review-log: approved by gpt-6.3-astra — verified at caf375583ae1, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Two real core private tests passed: staged output stays private before commit and local reading returns to the preserved final and export links without network… (2) Typecheck on identical TypeScript tree and current validate passed. — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on c5fdc39b4 for viewer and 57664d890 for Downloads. Retained local test results. No public mutation.

## acceptance

- Run `bun test apps/preview/tests/preview.spec.ts --test-name-pattern=private` to verify the committed publication, export links on return and zero network writes.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T16:25:32.600Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a0012317-all/work"}
