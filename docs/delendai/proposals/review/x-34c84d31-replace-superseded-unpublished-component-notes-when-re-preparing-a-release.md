---
id: x-34c84d31
title: "Replace superseded unpublished component notes when re-preparing a release"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T13:22:35.624Z
---

# x-34c84d31 — Replace superseded unpublished component notes when re-preparing a release

## goal

Regenerate the v0.30.0 release candidate with the updated SDK API classifications and keep component release notes consistent with annotated tags.

## why

After Go, .NET and Java snapshots gained the verified inspection APIs, the mechanical plan advanced all three SDKs to 0.2.0. Re-preparing kept entries for the superseded untagged patch versions and made them appear released.

## non-goals

- Rewrite any tagged section, change lifecycle stage, or bypass hosted certification.

## slices

- global_gate: none

### S1 — Replace obsolete draft notes and reconcile exact generated release metadata
- **Status**: review
- **Files**: `tools/scripts/release/engine/changelog-section.service.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `CHANGELOG.md`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Only remove the exact earlier version carried by the component ledger if the new version differs and there is no corresponding Git release tag. Keep all other changelog entries. Generate actual version changes with the release engine.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` to prove an untagged draft is replaced, tagged history is preserved byte for byte, and a repeat does not change the result."
  - "Run `bun run release:plan --json` and verify the project stays 0.30.0 pre-alpha, Go, .NET and Java each move to 0.2.0, and Composer retains its certified core compatibility."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on the same source and compare the tracked changes byte for byte. Verify no changelog retains a superseded draft header."
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail` before handing off to peer review and exact GitHub certification."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @ae664c9
- ledger: {"activeMs":481686,"agent":"gpt-6-luna","at":"2026-12-15T13:33:43.686Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-34c84d31-S1/replace-superseded-release-notes","wallMs":481686}
- shipped-in: `22adfc52605b`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @ae664c9

## acceptance

- Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` to prove an untagged draft is replaced, tagged history is preserved byte for byte, and a repeat does not change the result.
- Run `bun run release:plan --json` and verify the project stays 0.30.0 pre-alpha, Go, .NET and Java each move to 0.2.0, and Composer retains its certified core compatibility.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on the same source and compare the tracked changes byte for byte. Verify no changelog retains a superseded draft header.
- Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail` before handing off to peer review and exact GitHub certification.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T13:22:44.480Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-34c84d31-all-G2/work"}
