---
id: f-0783c5dc
title: "Version YamPdf Preview independently through Git"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:27:32.403Z
---

# f-0783c5dc — Version YamPdf Preview independently through Git

## goal

Preview has an independently computed SemVer, Git tag, component changelog and compatibility record in the shared release matrix.

## why

Preview is a user-facing product surface with its own validation. Its improvements should be traceable in certified releases even when registry packages are unchanged.

## non-goals

- Do not publish to a registry, deploy the application, or retag a previous project release.

## slices

- global_gate: none

### S1 — Certify Preview releases from the shared registry and ledger
- **Status**: pending
- **Files**: `releases/compatibility.json`, `releases/components.json`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/compatibility.service.ts`, `tools/scripts/release/engine/plan.script.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: e2e
- **Decisions**: Give versioned Git products a tag prefix without enabling registry publication. Manifestless versions come from the existing release ledger. Reuse component fingerprints, exact tag validation, compatibility generation and component changelog writing. Include release-relevant Preview commits in its own notes.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts` proves synthetic prepare and record are idempotent and produce an independent Preview tag and changelog with empty registry publication state."
  - "`bun test tools/scripts/release/engine/tests`, `bun run typecheck` and `bun run validate --only=releases` pass."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/baseline.spec.ts @8b64252
- ledger: {"activeMs":350284,"agent":"gpt-6.2-sol","at":"2026-12-11T07:34:31.284Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-0783c5dc-S1/version-preview-in-release-matrix","wallMs":350284}
- shipped-in: `b4657cc6c15f`

## acceptance

- `bun test tools/scripts/release/engine/tests/baseline.spec.ts` proves synthetic prepare and record are idempotent and produce an independent Preview tag and changelog with empty registry publication state.
- `bun test tools/scripts/release/engine/tests`, `bun run typecheck` and `bun run validate --only=releases` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:27:36.775Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-0783c5dc-all/preview-version-matrix"}
