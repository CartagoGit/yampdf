---
id: x-f724ac9d
title: "Select certification suites from semantic release metadata changes"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T11:57:12.198Z
---

# x-f724ac9d — Select certification suites from semantic release metadata changes

## goal

Retain valid prior evidence for unaffected runtime surfaces when a project patch updates only an independently released site application, while certifying the exact candidate and running affected site and repository checks.

## why

In run 52286852030 the certified baseline 9101d5f3 and candidate fea8021c8 differ in the root project version, Downloads version in release state and Downloads version in compatibility. The remaining production changes belong to Downloads and Docs. Replaying the selector with the actual prior artifact 18046158743 still selects Core, Tier-1 bindings, Preview and MCP. Core and bindings run sequentially.

## non-goals

- Changing the active v0.50.2 candidate, moving its certified base, changing publication permissions, skipping exact candidate certification, or suppressing tests when any unrecognized input changes.

## slices

- global_gate: none

### S1 — Classify bounded exact-tree release metadata before selecting reusable surfaces
- **Status**: review
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Preserve MCP certification for root project version changes. Use exact retained base and candidate tree comparison with the same fail-closed classifier for selection and final audit. Permit inheritance for Core, bindings and Preview only after validating the approved Docs application version fields across the endpoint and their intervening Git tree changes. Preserve Docs and gate, exact baseline authority, and conservative behavior for changes outside those fields, unknown input, and rollback.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with a Downloads-only metadata release, combined runtime and metadata changes, malformed or missing exact input, unsigned or inapplicable baseline evidence and resumed or reverted changes."
  - "Run `bun test tools/scripts/ci/certification.spec.ts` to verify that selection and final audit reach the same decision and no surface is covered by a failed, unrelated or missing exact certification."
  - "Run `bun run typecheck` and `bun run validate`; replay the exact source trees and retained baseline from run 52286852030 and record the selected surfaces."
- shipped-in: `f8ee5ced197c`
- ledger: {"activeMs":369568,"agent":"gpt-6.2-sol","at":"2026-12-28T12:16:16.568Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-f724ac9d-S1/select-certification-suites-from-semantic","wallMs":369568}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @f96a87b
- criterion-evidence: 2 pass tools/scripts/ci/certification.spec.ts @f96a87b

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with a Downloads-only metadata release, combined runtime and metadata changes, malformed or missing exact input, unsigned or inapplicable baseline evidence and resumed or reverted changes.
- Run `bun test tools/scripts/ci/certification.spec.ts` to verify that selection and final audit reach the same decision and no surface is covered by a failed, unrelated or missing exact certification.
- Run `bun run typecheck` and `bun run validate`; replay the exact source trees and retained baseline from run 52286852030 and record the selected surfaces.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T11:57:18.636Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-f724ac9d-all/work"}
