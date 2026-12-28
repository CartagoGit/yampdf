---
id: x-c342f462
title: "Keep consumer packaging fixes in mechanical changelogs"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T05:32:21.579Z
shipped-in:
  - "cada23dfa974a1e8ce5a6858dda20c1b01563d47"
---

# x-c342f462 — Keep consumer packaging fixes in mechanical changelogs

## goal

Record actual SDK documentation and packaging fixes in project and component changelogs before tagging an independently versioned release.

## why

The generated untagged 0.49.0 notes omit the source-link fixes and the Java SDK guide (077a0e28f, 90715f254, 4e1bc0ab3). The history selector correctly returns those commits, but the release commit scope exclusion subsequently drops them.

## non-goals

- No changes to tagged changelogs, explicit versions, established publication evidence, registries or production deployment.

## slices

- global_gate: none

### S1 — Keep consumer-facing release fixes and refresh the untagged candidate notes
- **Status**: done
- **Files**: `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/ruby/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/runner/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Rely on conventional commit type and exact production path membership for package fixes, while retaining exclusions for administrative types and other scopes. Refresh the untagged pre-alpha notes with the Release Engine only. Require byte-idempotent replay and preserve already published notes and receipts.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts` with a production-path fix(release) fixture and churn-only release commits."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on the untagged candidate. The notes must include the exact SDK source-link and Java guide changes, and the second replay must write no changes. Run `bun run validate`."
- shipped-in: `708fd6e5aeec`
- ledger: {"activeMs":196941,"agent":"gpt-6.2-sol","at":"2026-12-28T05:38:39.941Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c342f462-S1/keep-consumer-packaging-fixes-in-mechanical","wallMs":196941}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @708fd6e
- review-log: approved by gpt-6-luna — verified at cada23dfa974, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Reran in the owned review worktree: 7 passed, 0 failed, 89 assertions. Fixture includes production-path fix(release), release-scoped chore and docs-only fix(re… (2) First/second replay JSON report no changes, the replay diff artifacts are byte-identical (SHA-256 5e8b39e1912234642aed548730168ecf6a8047660bce3ca260943c4a5d802…

## acceptance

- Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts` with a production-path fix(release) fixture and churn-only release commits.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on the untagged candidate. The notes must include the exact SDK source-link and Java guide changes, and the second replay must write no changes. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T05:32:28.439Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c342f462-all/keep-package-fixes-in-release-notes"}
