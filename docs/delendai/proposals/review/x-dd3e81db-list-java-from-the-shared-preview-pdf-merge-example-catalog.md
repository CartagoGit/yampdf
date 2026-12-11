---
id: x-dd3e81db
title: "List Java from the shared Preview PDF merge example catalog"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T13:06:06.139Z
---

# x-dd3e81db — List Java from the shared Preview PDF merge example catalog

## goal

Expose every supported local worker merge example through the shared catalog, including an independently verified Java example and translated setup guidance.

## why

The Java worker SDK and merge example are in the shared catalog, but the Preview merge dialog still lists Go and .NET explicitly. Its independent labels and setup switch omit the new Java example.

## non-goals

- Change the merge input limits or expose local worker examples as executable projection runtimes.

## slices

- global_gate: none

### S1 — Populate the merge example picker from the supported SDK catalog
- **Status**: pending
- **Files**: `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/browser.spec.ts`, `libs/capabilities/sdk-source.registry.ts`
- **Gate**: e2e
- **Decisions**: Use the existing language order and descriptor title for the picker. Keep translated setup keyed by the actual SDK. Reuse the copy control and deterministic duplicate-filename workaround.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'merge dialog orders PDF inputs' --bail` proves Go, .NET and Java are selectable, Java stays out of the projection runtime picker, its generated code copies exactly, its Spanish setup mentions the offline JARs, and duplicate input names keep stable generated names."
  - "`javac --release 17 -Xlint:all -Werror` compiles the generated Example.java against the extracted SDK JARs, and running the compiled sample without network access preserves the ordered page boxes for filenames containing quotes and Unicode."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @64021a4
- ledger: {"activeMs":218682,"agent":"gpt-6.2-sol","at":"2026-12-11T13:12:03.682Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-dd3e81db-S1/use-catalog-in-merge-language-picker","wallMs":218682}
- shipped-in: `88fe59087475`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'merge dialog orders PDF inputs' --bail` proves Go, .NET and Java are selectable, Java stays out of the projection runtime picker, its generated code copies exactly, its Spanish setup mentions the offline JARs, and duplicate input names keep stable generated names.
- `javac --release 17 -Xlint:all -Werror` compiles the generated Example.java against the extracted SDK JARs, and running the compiled sample without network access preserves the ordered page boxes for filenames containing quotes and Unicode.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T13:06:11.024Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-dd3e81db-all/show-java-in-preview-merge-examples"}
