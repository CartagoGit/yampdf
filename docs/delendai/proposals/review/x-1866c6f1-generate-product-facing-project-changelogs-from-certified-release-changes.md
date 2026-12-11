---
id: x-1866c6f1
title: "Generate product-facing project changelogs from certified release changes"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T01:54:43.390Z
---

# x-1866c6f1 — Generate product-facing project changelogs from certified release changes

## goal

Record user-visible Preview, distribution, security and SDK improvements in the automated project changelog for each new Git release.

## why

YamPdf v0.8.0 is a certified release with new Preview code copying and pinned native Sass distribution. Its generated project changelog lists only links to changed component changelogs, so someone reading the project release cannot discover app-only changes. Read changes mechanically from the exact selected baseline and candidate without adding manual version steps.

## non-goals

- Do not retag earlier releases, change lifecycle rules, or publish to a registry.
- Do not repeat Delendai lifecycle commits, tests or release-preparation commits as product changes.

## slices

- global_gate: none

### S1 — Write deterministic project notes alongside the component index
- **Status**: pending
- **Files**: `tools/scripts/release/engine/prepare.script.ts`, `new:tools/scripts/release/engine/project-changelog.service.ts`, `new:tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: e2e
- **Decisions**: Read conventional change subjects and their touched product files over the exact resolved release range. Include product-facing Preview, package and security changes without turning maintenance or duplicate release-merge commits into notes. Keep component links, lifecycle notes, deterministic ordering, prepare idempotence, and support for an empty project-note list. Preserve existing tagged changelogs.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` proves a Preview-only change is represented in project notes, repeated subjects are deduplicated and maintenance-only changes stay out."
  - "`bun test tools/scripts/release/engine/tests/ --bail` and `bun run validate` exit 0 and repeated preparation writes identical bytes."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @bb27d39
- ledger: {"activeMs":101822,"agent":"gpt-6.2-sol","at":"2026-12-11T02:04:41.822Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1866c6f1-S1/project-release-notes-engine","wallMs":101822}
- shipped-in: `60d73330f710`

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` proves a Preview-only change is represented in project notes, repeated subjects are deduplicated and maintenance-only changes stay out.
- `bun test tools/scripts/release/engine/tests/ --bail` and `bun run validate` exit 0 and repeated preparation writes identical bytes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T01:54:46.840Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1866c6f1-all/project-release-notes"}
