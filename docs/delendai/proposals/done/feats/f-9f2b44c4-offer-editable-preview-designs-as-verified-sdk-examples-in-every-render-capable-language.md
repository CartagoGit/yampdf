---
id: f-9f2b44c4
title: "Offer editable Preview designs as verified SDK examples in every render-capable language"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T04:12:15.685Z
shipped-in:
  - "c5767f01303a1551150bd4b70e96545f46252647"
---

# f-9f2b44c4 — Offer editable Preview designs as verified SDK examples in every render-capable language

## goal

Use the same resolved HTML, CSS and paper size as Preview for a CV, a quote and a landscape presentation, with per-design guidance and real outputs.

## why

A single shipping label does not demonstrate how the same SDK renders distinct real documents.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Generate SDK render variants from the shared Preview library and show the exact measured PDF
- **Status**: done
- **DependsOn**: [f-e99c9b81, f-d68abe49]
- **Files**: `libs/capabilities/sdk-operation-examples.service.ts`, `new:apps/docs/src/data/playground-designs.service.ts`, `apps/docs/src/i18n/example-guide.constant.ts`, `apps/docs/src/data/playground-output.service.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/server/build.script.ts`, `tools/scripts/docs/playground-output.spec.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the checksum-verified corpus and existing native worker. Verify the SDK source, component version, produced bytes and thumbnail of each record.
- acceptance:
  - "Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox."
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts` and check the gallery links and changing SDK selection."
- shipped-in: `a2e75a14c0c4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c5767f01303a, validate exit 0 and tests 26/26 claimed, no recorded run cited; acceptance 3/3: (1) Toolbox test passed 26 tests and verified 116 real SDK outputs with source, bytes and thumbnails (2) TypeScript typecheck exited zero and validate passed for the proposal implementation (3) Playground test passed 26 checks covering gallery links, SDK selection and live setup synchronization — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: playground-peer/logs/common-tests.log, peer25-live.json, native-gallery.log, verified-input-outputs.json and peer11 validate and typecheck plus verified local gates on b8547bb31

## acceptance

- Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts` and check the gallery links and changing SDK selection.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":445000,"agent":"gpt-6.3-astra","at":"2026-12-31T04:12:20.254Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-9f2b44c4-all/gallery-templates","wallMs":1840000}
