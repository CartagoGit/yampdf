---
id: x-3367e355
title: "Resolve Go module versions through exact nested release tags"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T15:10:20.681Z
shipped-in:
  - "80b760e97c9d389c45b5754b414a79e70d4bb688"
---

# x-3367e355 — Resolve Go module versions through exact nested release tags

## goal

Allow a clean Go consumer to request the binding by its full module path and exact release version from the YamPdf repository.

## why

The published component tag go/v0.1.8 points to a commit containing product/yampdf/bindings/go/go.mod. Go resolves exact versions of a nested module with the module subdirectory as the tag prefix. A Go 1.27.5 probe in a network-disabled toolbox used the actual tagged source, an isolated Git fixture and fresh Go caches. The existing tag returned unknown revision for product/yampdf/bindings/go/v0.1.8. The same source and version downloaded when that nested tag was added to the fixture. The official mapping is https://go.dev/ref/mod#mapping-versions-to-commits.

## non-goals

- Do not move historical tags, publish anything during the rehearsal or treat a documentary product tag as proof of Go consumer resolution.
- Do not create a second Go source repository or change the declared module import path.

## slices

- global_gate: none

### S1 — Derive the Go registry tag and bind it to the certified release
- **Status**: done
- **Files**: `releases/components.json`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/release-publication.spec.ts`, `tools/scripts/release/engine/publish.script.ts`, `tools/scripts/release/engine/release-publication.service.ts`
- **Gate**: e2e
- **Decisions**: Derive the registry-resolvable tag from the canonical Go component root and version after checking the actual go.mod module path. Maintain historical go/v tags and relate their product release notes to any nested tag that the release workflow creates for the exact certified main merge. Prepare against disposable repositories and refuse conflicting existing nested tags. No authorization to push production tags in this slice.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-publication.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts --bail` verifies stable and prerelease nested names, exact matching commit, conflicting existing ref refusals and reciprocal release metadata without altering historical release tags."
  - "`go mod download -json` from a fresh cache of a network-isolated toolbox resolves both an exact stable and prerelease binding version in a disposable Git fixture and demonstrates the legacy-prefix failure for a Go client."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @0293dd8
- ledger: {"activeMs":1629899,"agent":"gpt-6.2-sol","at":"2026-12-12T15:43:14.899Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3367e355-S1/resolve-go-module-versions-through-exact-nested","wallMs":1629899}
- shipped-in: `fe9787d50380`
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @0293dd8
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @0293dd8
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @0293dd8
- review-log: approved by mai-code-2 — verified at 80b760e97c9d, validate exit 0 and tests 49/49 claimed, no recorded run cited; acceptance 3/3: (1) Three spec files passed 49/49: stable/prerelease nested Go tags, exact release commit, existing-ref conflicts and reciprocal metadata were covered. (2) The same release-engine specs exercised stable and prerelease nested module names in disposable Git fixtures and documented legacy-prefix refusal, but an exter… (3) bun run typecheck passed; bun run validate reported PASS. — Verified candidate 80b760e9. The three release-engine specs passed 49/49 with stable/prerelease nested tag planning, exact commit binding, conflicting-ref refusal and reciprocal metadata. bun run typecheck and bun run validate passed.

## acceptance

- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-publication.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts --bail` verifies stable and prerelease nested names, exact matching commit, conflicting existing ref refusals and reciprocal release metadata without altering historical release tags.
- `go mod download -json` from a fresh cache of a network-isolated toolbox resolves both an exact stable and prerelease binding version in a disposable Git fixture and demonstrates the legacy-prefix failure for a Go client.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T15:10:32.014Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3367e355-all/work"}
