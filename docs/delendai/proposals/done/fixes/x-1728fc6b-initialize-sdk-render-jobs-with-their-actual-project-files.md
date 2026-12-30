---
id: x-1728fc6b
title: "Initialize SDK render jobs with their actual project files"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:16:32.444Z
shipped-in:
  - "ceedd0c4e8483edb115d45b3371be1a55759b119"
---

# x-1728fc6b — Initialize SDK render jobs with their actual project files

## goal

Show the source of each HTML, stylesheet and data field where the job is built, without empty placeholders or later mutations.

## why

A copied TypeScript example looks incomplete because html and styles are printed as empty strings before loading the files. Assigning to inferred empty arrays or literal types can also prevent valid strict code.

## non-goals

- Keep the inline and separate file choices, C ABI integration and ZIP contract. Do not lose data, worker semantics, or document order.

## slices

- global_gate: none

### S1 — Emit direct project source expressions with safe job-path lookup
- **Status**: done
- **Files**: `libs/capabilities/sdk-source.registry.ts`, `apps/preview/tests/sdk-truth.spec.ts`
- **Gate**: type
- **Decisions**: Keep the neutral source plan and indexed file assignments. Use structural source expressions distinct from user content, never global replacements. Preserve literal empty inputs, nested data and batch ordering.
- acceptance:
  - "Run `bun test apps/preview/tests/sdk-truth.spec.ts` to check exact multi-file and inline jobs, including user values resembling placeholders and empty slots."
  - "Run `bun run typecheck` and `bun run validate`. Execute the generated entrypoints to verify file content and saved output."
- shipped-in: `ceedd0c4e848`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at ceedd0c4e848, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 2/2: (1) Executed on the landed 112e36484 snapshot: 13/13 pass, 159 assertions. The test includes multi-file batch reconstruction, unrelated placeholder-like strings, e… (2) Both typecheck and bun run validate executed sequentially on the 112e36484 review snapshot and exited 0. I also executed a generated TypeScript files-mode entr… — Independent review found no defects. Source expressions are mapped by structural JSON paths and preserve inline values, empty slots, batch order, and repeat data. Focused source tests pass; the generated TypeScript files entrypoint was also executed with a stubbed renderer/save boundary to check exact file reconstruction and output path.

## acceptance

- Run `bun test apps/preview/tests/sdk-truth.spec.ts` to check exact multi-file and inline jobs, including user values resembling placeholders and empty slots.
- Run `bun run typecheck` and `bun run validate`. Execute the generated entrypoints to verify file content and saved output.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":466592,"agent":"gpt-6.3-astra","at":"2026-12-30T20:16:41.929Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1728fc6b-all/direct-source","wallMs":466592}
