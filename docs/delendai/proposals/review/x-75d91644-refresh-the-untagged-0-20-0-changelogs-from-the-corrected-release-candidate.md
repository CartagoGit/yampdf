---
id: x-75d91644
title: "Refresh the untagged 0.20.0 changelogs from the corrected release candidate"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.21
createdAt: 2026-12-13T16:27:09.821Z
---

# x-75d91644 — Refresh the untagged 0.20.0 changelogs from the corrected release candidate

## goal

Include the integrated Preview mobile adjustment and Chromium readiness fix in the mechanically generated project and component changelogs before Git promotion.

## why

The original 0.20.0 preparation predates both corrected source changes. The standard nonpublishing Release Engine preparation on the reviewed renderer source rewrites only the project, Core and Preview changelogs while the dry-run reports no component version changes.

## non-goals

- Change versions, edit past releases, hand-edit release notes, publish to package registries, upload Release assets or deploy.

## slices

- global_gate: none

### S1 — Regenerate and verify the exact candidate notes
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Run the existing generator after the renderer correction and CI fixes land, and retain every additional legitimate delivered change reported by that generator. Limit scope to the three reviewed changelogs, and confirm the candidate remains pre-alpha 0.20.0 with stable component versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, confirm the second diff is identical, and confirm the Preview and Core fixes appear in their corresponding notes and in project notes."
  - "Run `bun run validate` and `bun run typecheck` and require both to succeed on the resulting release candidate."
- ledger: {"activeMs":67159,"agent":"gpt-6-luna","at":"2026-12-13T16:31:12.159Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-75d91644-S1/refresh-the-untagged-0-20-0-changelogs-from-the","wallMs":67159}
- shipped-in: `3c7475434801`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, confirm the second diff is identical, and confirm the Preview and Core fixes appear in their corresponding notes and in project notes.
- Run `bun run validate` and `bun run typecheck` and require both to succeed on the resulting release candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T16:27:14.180Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-75d91644-all/work"}
