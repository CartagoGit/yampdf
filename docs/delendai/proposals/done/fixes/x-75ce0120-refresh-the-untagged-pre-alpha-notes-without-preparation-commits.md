---
id: x-75ce0120
title: "Refresh the untagged pre-alpha notes without preparation commits"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T08:28:11.861Z
shipped-in:
  - "18bf481a1242"
---

# x-75ce0120 — Refresh the untagged pre-alpha notes without preparation commits

## goal

Regenerate v0.19.0 notes after the initial viewer label fix while excluding mechanical preparation from customer-visible change history.

## why

The still-untagged exact 0.19.0 candidate mechanically regenerated six notes without changing any version, but included its own historical plain commit Prepare YamPdf 0.19.0 pre-alpha Git release in root and multiple component changelogs. The current changelog excludes conventional release scope and intentionally preserves genuine plain product commits. The candidate must include the verified Preview fix and retain truthful core range requirements.

## non-goals

- Hand edit generated change entries, change the planned version or lifecycle, modify tagged sections, promote without CI, or publish a package.

## slices

- global_gate: none

### S1 — Exclude verified release preparation from changelog history and regenerate the candidate notes
- **Status**: done
- **Files**: `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`
- **Gate**: e2e
- **Decisions**: Continue filtering conventional chore(release) subjects. Recognize historical plain Prepare YamPdf subjects only when the changed tree is a mechanical untagged version preparation: its parent and commit manifests/ledger identify the version transition and the complete changed paths are limited to generated release outputs and version projections. Preserve both genuine plain product and conventional fix subjects. Optionally factor this check minimally using existing registry version-file definitions. Run prepare twice after the viewer fix, accept only canonical generated changes, keep accurate new core range/dependency notes, and record unchanged publish ledger.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves genuine changes survive, a historical preparation-only commit is excluded, and a similar subject with production-source edits remains visible."
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` preserves v0.19.0 pre-alpha, lists the actual viewer fix once in root and Preview notes, and a second run produces an identical diff. `bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @32b3d4e
- ledger: {"activeMs":296954,"agent":"gpt-6.2-sol","at":"2026-12-13T08:35:40.954Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-75ce0120-S1/refresh-the-untagged-pre-alpha-notes-without","wallMs":296954}
- shipped-in: `18bf481a1242`
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @32b3d4e
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: x-11b467fe
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @32b3d4e
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @32b3d4e
- review-log: requested_changes by mai-code-2-flash — S1 first gate does not complete: baseline spec fails on a missing fixture commit; typecheck and validate pass.; unmet: `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves genuine changes survive, a historical preparation-only commit is excluded, and a similar subject with production-source edits remains visible. => Ran once; 10 tests ran, then a version never decreases, even if the manifest carries a newer one failed after 5194 ms with git ls-tree -r --name-only db04fa860e652b2824775e9f20919e8832ad69b1 -- bindings/lib. The suite bailed before the project-changelog cases ran, so the named criterion did not exit 0.

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves genuine changes survive, a historical preparation-only commit is excluded, and a similar subject with production-source edits remains visible.
- `bun tools/scripts/release/engine/prepare.script.ts --json` preserves v0.19.0 pre-alpha, lists the actual viewer fix once in root and Preview notes, and a second run produces an identical diff. `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T08:28:18.327Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-75ce0120-all/work"}
