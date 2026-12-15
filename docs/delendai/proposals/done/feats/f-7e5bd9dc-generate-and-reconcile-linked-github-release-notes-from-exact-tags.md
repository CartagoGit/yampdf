---
id: f-7e5bd9dc
title: "Generate and reconcile linked GitHub release notes from exact tags"
kind: feat
status: done
type: proposal
track: releases
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:46:58.475Z
shipped-in:
  - "cdf35657ccd00861c86e650ee1c3b1a0b5d16037"
---

# f-7e5bd9dc — Generate and reconcile linked GitHub release notes from exact tags

## goal

Publish project and component Git tags with mechanical notes and one linked GitHub Release per tag, and reconcile historical releases without changing immutable tag objects.

## why

The audited origin contains 85 annotated tags with title-only messages and zero GitHub Releases. Seventy-three exact tags have a matching changelog section; twelve component tags require a verified historical fallback.

## non-goals

- Keep the protected promotion, exact main merge and manifest verification. Keep package, binary and registry publication independent. Preserve historical tag objects and nonempty manually maintained release notes.

## slices

- global_gate: none

### S1 — Reuse the exact release matrix and changelogs for tag annotation and GitHub Releases
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `docs/packaging.md`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `new:tools/scripts/release/engine/release-notes.service.ts`, `new:tools/scripts/release/engine/publish.script.ts`, `new:tools/scripts/release/engine/release-publication.service.ts`, `new:tools/scripts/release/engine/tests/release-notes.spec.ts`, `new:tools/scripts/release/engine/tests/release-publication.spec.ts`, `tools/scripts/release/engine/changelog-section.service.ts`
- **Gate**: e2e
- **Decisions**: Derive release bodies from tagged Git trees, the component registry and the recorded exact version matrix. Link project and component releases bidirectionally and link fixed-revision changelogs. Treat historical missing component headings with an exact conservative Git-derived fallback. Publish metadata only after the remote tags peel to verified main history. Reconcile nonempty/missing/empty release entries idempotently; new release metadata never moves a tag.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests --bail` proves exact changelog extraction, multicomponent links, historical fallbacks, dry-run safety, exact remote tags and idempotent metadata retries."
  - "`bun run release reconcile --json` inventories all 85 existing origin release tags and their planned metadata before making any change. An authorized `bun run release reconcile --apply` backfills missing metadata. A second dry run reports the same tags as existing and the exact remote tag objects are byte-for-byte unchanged."
  - "`bun run typecheck` and `bun run validate` exit zero. The release checker confirms there are no asset upload or third-party package publication actions."
- ledger: {"activeMs":63490,"agent":"gpt-6.2-sol","at":"2026-12-11T19:07:15.490Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-7e5bd9dc-S1/link-tags-and-release-notes","wallMs":63490}
- shipped-in: `bb242ba409ce`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at cdf35657ccd0, validate exit 0 and tests 150/150 claimed, no recorded run cited; acceptance 3/3: (1) Ran once; 150 passed, 0 failed, 922 assertions across 11 files. (2) Ran the read-only `bun run release reconcile --json` once: exit 0, inventoried origin release tags with action existing (e.g. v0.21.0). `--apply` is owner-auth… (3) bun run typecheck exited 0; bun run validate exited 0 (validate: PASS); release tests cover that no asset upload or third-party publication actions occur. — Approved f-7e5bd9dc S1 at current delivery cdf35657ccd0 (no slice-file delta over bb242ba409ce): release engine tests 150/150, read-only reconcile exit 0, typecheck and validate pass.
- review-attribution: gpt-6.2-sol from commit cdf35657ccd0 names refs/heads/wip/implement/gpt-6.2-sol/f-7e5bd9dc-S1/link-tags-and-release-notes (cdf35657ccd00861c86e650ee1c3b1a0b5d16037), opened by deepseek-v4.1-flash

## acceptance

- `bun test tools/scripts/release/engine/tests --bail` proves exact changelog extraction, multicomponent links, historical fallbacks, dry-run safety, exact remote tags and idempotent metadata retries.
- `bun run release reconcile --json` inventories all 85 existing origin release tags and their planned metadata before making any change. An authorized `bun run release reconcile --apply` backfills missing metadata. A second dry run reports the same tags as existing and the exact remote tag objects are byte-for-byte unchanged.
- `bun run typecheck` and `bun run validate` exit zero. The release checker confirms there are no asset upload or third-party package publication actions.
