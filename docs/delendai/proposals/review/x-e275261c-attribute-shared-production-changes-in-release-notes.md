---
id: x-e275261c
title: "Attribute shared production changes in release notes"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T02:14:32.817Z
---

# x-e275261c — Attribute shared production changes in release notes

## goal

Carry production changes that affect release fingerprints into the generated project and affected component changelogs, tag annotations and GitHub release bodies.

## why

On develop 5a6e1730, an isolated synthetic repository ran the real Release Engine against a resolver-only fix. The only changed file was libs/native/platform-package.service.ts. Preparation advanced the project from 0.0.1 to 0.0.2 and both the npm TypeScript fixture SDK (publishable=true) and Preview (publishable=false) from 0.1.0 to 0.1.1, with no core bump. The resolver subject appeared in none of the generated project, SDK and Preview changelogs and none of their exact-revision release bodies. The engine includes shared production inputs in fingerprints since x-635ef3ef, but note generation still scopes Git history to component roots. Registry-publishable changelogs also omit all Git change subjects and report planner compatibility facts alone. Existing history fallback in release-notes.service.ts omits the same shared paths for components with no matching changelog. Earlier proposals verify version classification, immutable changelog entries and tag publication, and do not cover this attribution gap.

## non-goals

- Keep component and project version decisions unchanged.
- Keep existing tags, GitHub releases and published changelog sections byte-identical.
- Keep release packaging and registry publication out of this change.

## slices

- global_gate: none

### S1 — Use registry production scope for component and project release notes
- **Status**: review
- **Files**: `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Reuse productionInputPaths and matchesProductionInput from the release engine to attribute a Git change to each affected release from its existing effective component baseline. Include target and historical registry paths for renames and historical layouts rather than adding a second input declaration. Select a commit only when at least one changed path belongs to the release scope. Preserve the existing conventional-commit classification, project packaging and toolbox scopes, compatibility facts and notes format. Deduplicate overlapping declared inputs and repeated descriptions deterministically and add scoped change subjects to the changelogs of both distribution kinds. Apply the same production scope to component history fallback. Keep tag annotations and GitHub release bodies derived from the exact candidate changelogs, preserving previous release objects. Select the highest reachable stable component version for its history baseline, including when two annotated tags share a timestamp.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ --timeout 60000` runs the real preparation and exact-revision note builder on synthetic history. A shared resolver fix bumps its npm SDK consumer (publishable=true) and Preview consumer (publishable=false), and appears exactly once in the new project and both consumer changelog and tag bodies. An unrelated component has no bump or borrowed note."
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts` proves that documentation and specs under declared shared directories create no release note, existing production paths declared after a release remain comparable, and historical layouts and the exact missing-component-section fallback retain correct shared attribution. A preparation retry on an untagged candidate is byte-identical and a tagged section is frozen."
  - "`bun run validate` confirms version and changelog consistency without creating tags or releases."
- shipped-in: `32bab849f89c`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @52dfb50
- ledger: {"activeMs":506234,"agent":"gpt-6.2-sol","at":"2026-12-12T02:41:16.766Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e275261c-S1/generate-production-release-notes","wallMs":506234}

## acceptance

- `bun test tools/scripts/release/engine/tests/ --timeout 60000` runs the real preparation and exact-revision note builder on synthetic history. A shared resolver fix bumps its npm SDK consumer (publishable=true) and Preview consumer (publishable=false), and appears exactly once in the new project and both consumer changelog and tag bodies. An unrelated component has no bump or borrowed note.
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts` proves that documentation and specs under declared shared directories create no release note, existing production paths declared after a release remain comparable, and historical layouts and the exact missing-component-section fallback retain correct shared attribution. A preparation retry on an untagged candidate is byte-identical and a tagged section is frozen.
- `bun run validate` confirms version and changelog consistency without creating tags or releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T02:14:37.573Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e275261c-all/shared-production-release-notes"}
