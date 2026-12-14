---
id: c-5bbc1685
title: "Prepare the pre-alpha release for the shared design system"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T23:25:13.133Z
---

# c-5bbc1685 — Prepare the pre-alpha release for the shared design system

## goal

Generate and verify the mechanical release metadata and promote the exact integrated public user interface with its reciprocal project and component release notes.

## why

Preview, the dashboard and the public applications now use the same application shell and localized preferences. Package activity explains its registry and release-file measurements independently. Pages serves exact validated release tags, so the public update requires a certified pre-alpha release candidate.

## non-goals

- Keep the pre-alpha lifecycle stage and existing registry authorization.
- Do not bundle unrelated native optimizations into this front-end release or replace historical release assets.

## slices

- global_gate: none

### S1 — Prepare deterministic release metadata for the exact UI candidate
- **Status**: pending
- **Files**: `CHANGELOG.md`, `package.json`, `releases/state.json`, `releases/compatibility.json`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/benchmarks/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use the existing release engine against the current integrated revision after the front-end tests and reviews. Keep recorded npm receipts and use the exact hosted promotion and static Pages workflow. The engine determines the numerical version and affected components. Its plan on the integrated package-activity implementation is YamPdf 0.28.0 (pre-alpha), with patch updates for Preview, Benchmarks and Downloads.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` is byte-identical across repeated preparation and preserves publication receipts."
  - "`bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata and exact promotion guardrails."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `babfc8b25d1a`

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --json` is byte-identical across repeated preparation and preserves publication receipts.
- `bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata and exact promotion guardrails.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1532303,"agent":"gpt-6-luna","at":"2026-12-14T23:25:19.697Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-5bbc1685-all-G2/prepare-ui-patch","wallMs":1532303}
