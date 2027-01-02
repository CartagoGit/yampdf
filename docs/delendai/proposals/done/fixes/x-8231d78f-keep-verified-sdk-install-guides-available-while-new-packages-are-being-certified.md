---
id: x-8231d78f
title: "Keep verified SDK install guides available while new packages are being certified"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:20:26.881Z
shipped-in:
  - "e0ff4219f1a5dd6295d490f97ccc1911abefe462"
---

# x-8231d78f — Keep verified SDK install guides available while new packages are being certified

## goal

Use the exact proven public registry install command in each documentation tab, independently of newer local and source-only component versions.

## why

The release gate saw only five icons instead of eight because npm, PyPI and crates.io had newer local candidates without published receipts.

## non-goals

- Do not claim an unverified version or change which source can run an SDK example.

## slices

- global_gate: none

### S1 — Preserve public package tabs across candidate preparation
- **Status**: done
- **DependsOn**: [x-9937278b, x-6e8cba11, c-38c0829c]
- **Files**: `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.registry.ts`, `apps/docs/src/data/distribution.service.ts`, `apps/docs/src/components/install-guides.component.tsx`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/reader.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing public receipt resolver. Check all expected language icons by identity in browsers.
- acceptance:
  - "Run `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/reader.spec.ts` and check a newer local version can never replace a verified installation command."
  - "Run `bun run validate` and `bun run typecheck`."
- shipped-in: `90c11c01f607`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at e0ff4219f1a5, validate exit 0 and tests 31/31 claimed, no recorded run cited; acceptance 2/2: (1) Distribution and reader tests passed 31 tests with 702 expectations, including SDK icon and candidate command checks. (2) bun run validate and bun run typecheck both exited 0 in the orchestrator gate. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer27-dist.log and peer27-wasm.log (the omitted browser operation reran with the actual Rust adapter), validation and types passed on 605b58f65.

## acceptance

- Run `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/reader.spec.ts` and check a newer local version can never replace a verified installation command.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":208609,"agent":"gpt-6.3-astra","at":"2026-12-30T21:20:31.169Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-8231d78f-all/public-tabs","wallMs":208609}
