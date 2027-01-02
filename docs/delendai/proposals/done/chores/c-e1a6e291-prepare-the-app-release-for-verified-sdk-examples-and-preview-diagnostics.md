---
id: c-e1a6e291
title: "Prepare the app release for verified SDK examples and Preview diagnostics"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:57:29.226Z
shipped-in:
  - "333ddb4288c1c863b6e3651079761b3cbc5ec8e5"
---

# c-e1a6e291 — Prepare the app release for verified SDK examples and Preview diagnostics

## goal

Ship the four affected apps with their own changelogs and one numeric project release from the validated development head. Reconcile the verified package publication receipts so installation guidance resolves the current release.

## why

The SDK gallery now executes the full catalog, Preview identifies blocked exports and Downloads and Benchmarks improve the shared reading experience.

## non-goals

- Do not change lifecycle, hand-edit versions, deploy production or upload packages directly.

## slices

- global_gate: none

### S1 — Prepare and validate the numeric alpha release with the Release Engine
- **Status**: done
- **DependsOn**: [x-58c0a533, x-ad257c9d, x-d693a234, f-d68abe49, x-c2200e26, f-e99c9b81, c-2811d9c7]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`, `new:docs/delendai/evidence/sdk-gallery-0.75.0.md`
- **Gate**: type
- **Decisions**: Generate twice and compare bytes. Require the exact component plan and compatibility gate before submission. Reconcile confirmed public package receipts before building installation examples and retain a short verification record.
- acceptance:
  - "Run `bun run release:plan --json` and verify zero blockers and the exact changed components."
  - "Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing."
- shipped-in: `dc93d5aa87dc`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 333ddb4288c1, validate exit 0 and tests 151/151 claimed, no recorded run cited; acceptance 2/2: (1) Release plan passed with zero blockers and exact Preview 0.11.21, Benchmarks 0.1.30, Downloads 0.1.41 and Docs 0.1.22 versions. (2) Second preparation remained byte-identical; compatibility passed 14 components and hosted bun run validate passed 151 tests. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer16-evidence-c-e1a6e291.json, matching preparation checksums and verified GitHub gate 52901624410

## acceptance

- Run `bun run release:plan --json` and verify zero blockers and the exact changed components.
- Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":478758,"agent":"gpt-6.3-astra","at":"2026-12-31T03:57:35.205Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-e1a6e291-all/gallery-release","wallMs":478758}
