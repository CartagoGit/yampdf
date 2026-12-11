---
id: x-e95b2166
title: "Validate native image evidence and its publication references with one model"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:22:34.934Z
---

# x-e95b2166 — Validate native image evidence and its publication references with one model

## goal

Accept only well-formed image evidence and prevent unrecognized or mixed placement metadata from being shown as belonging to the displayed PDF.

## why

Latest audit Y12 identified shallow shape checks. The native worker metadata and the browser publication model each described the same placement fields separately. Nested shapes, digests and descriptor references were only partly checked, and an invalid shape could be handed to the measurements view.

## non-goals

- Preserve the Rust evidence layout, explicit evidence limits and known metadata-unavailable fallback without upgrading measurement guarantees.
- Do not change render, image optimization, timing, browser resources or retained PDF bytes.

## slices

- global_gate: none

### S1 — Reuse one native placement model and verify fields and publication ownership
- **Status**: pending
- **Files**: `new:libs/native/image-evidence.model.ts`, `tools/scripts/rust/native.helper.ts`, `apps/preview/src/domain/image-evidence.model.ts`, `new:apps/preview/tests/image-evidence-shape.spec.ts`
- **Gate**: e2e
- **Decisions**: Use one TypeScript model for the native placement shape and validation. Browser-published fields extend the native evidence, check publication and ordinal identity, and match the exact referenced descriptor before freezing. Keep worker frame byte caps and preserve the typed metadata limit variant. Legacy native names are re-exported for existing callers.
- acceptance:
  - "`bun test apps/preview/tests/image-evidence-shape.spec.ts apps/preview/tests/image-evidence.spec.ts --bail` proves typed rejection of incomplete nested values and invalid descriptors and verifies the real PDF envelope through native rendering, staging and exact publication."
  - "`bun run typecheck` and `bun run validate` exit 0 in the exact implementation worktree."
- criterion-evidence: 1 fail apps/preview/tests/image-evidence-shape.spec.ts @06f391a
- ledger: {"activeMs":323015,"agent":"gpt-6.2-sol","at":"2026-12-11T20:49:41.015Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e95b2166-S1/verify-nested-image-evidence-identities","wallMs":2134015}
- shipped-in: `2ad43a1fe710`

## acceptance

- `bun test apps/preview/tests/image-evidence-shape.spec.ts apps/preview/tests/image-evidence.spec.ts --bail` proves typed rejection of incomplete nested values and invalid descriptors and verifies the real PDF envelope through native rendering, staging and exact publication.
- `bun run typecheck` and `bun run validate` exit 0 in the exact implementation worktree.
