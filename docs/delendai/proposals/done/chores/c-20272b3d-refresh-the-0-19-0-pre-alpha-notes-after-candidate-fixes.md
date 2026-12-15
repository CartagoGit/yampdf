---
id: c-20272b3d
title: "Refresh the 0.19.0 pre-alpha notes after candidate fixes"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T09:38:58.214Z
shipped-in:
  - "dc57b52e1745"
---

# c-20272b3d — Refresh the 0.19.0 pre-alpha notes after candidate fixes

## goal

Regenerate the untagged Git-only release candidate from the final developed source and certify the generated notes for exact promotion.

## why

The first generated 0.19.0 notes were validated before the selected SDK Preview delivery and subsequent correctness fixes. The existing Release Engine can refresh the untagged release mechanically. The prepared versions, lifecycle and empty registry publication state still describe a pre-alpha.

## non-goals

- Advance the lifecycle to alpha
- Publish registry packages, release assets or a production deployment
- Hand edit a version or changelog

## slices

- global_gate: none

### S1 — Regenerate and validate exact pre-alpha notes
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`
- **Gate**: e2e
- **Decisions**: Use the existing idempotent preparation on the final candidate HEAD. Determine the exact generated path scope from a clean provisional run and amend the slice if required before committing. Keep current versions and the registry publication ledger unchanged. Build every candidate release body offline before the normal exact CI promotion gate. Keep generated-only commits under the conventional release scope.
- acceptance:
  - "`bun run release:plan --json` reports the exact work candidate and version 0.19.0 pre-alpha with no blockers."
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` generates exact release notes and produces identical file bytes on the second run, with unchanged component versions and registry publication state."
  - "`bun test tools/scripts/release/engine/tests --bail` proves deterministic preparation, annotation and note links, and the exact offline candidate opens eleven release bodies containing a source link and reciprocal project and component links."
  - "`bun run validate` exits 0 before the canonical delivery."
- ledger: {"activeMs":161900,"agent":"gpt-6.2-sol","at":"2026-12-13T09:44:59.900Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-20272b3d-S1/refresh-the-0-19-0-pre-alpha-notes-after","wallMs":161900}
- shipped-in: `dc57b52e1745`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: c-c98be859
- review-log: requested_changes by mai-code-2-flash — S1 changes in G15: release-engine tests 146/146 and validate pass; exact 0.19.0 plan/preparation target mismatch blocks acceptance.; unmet: `bun run release:plan --json` reports the exact work candidate and version 0.19.0 pre-alpha with no blockers. => G15 plan reported baseline 8bf08a948ff3, target 6fc306c4b742, project 0.20.0 -> 0.20.1 pre-alpha, blockers [], so it is not the exact 0.19.0 pre-alpha plan required.; unmet: `bun tools/scripts/release/engine/prepare.script.ts --json` generates exact release notes and produces identical file bytes on the second run, with unchanged component versions and registry publication state. => both runs were byte-idempotent by changes=[], but they projected 0.20.1, not 0.19.0 pre-alpha; unchanged component/registry state was confirmed.

## acceptance

- `bun run release:plan --json` reports the exact work candidate and version 0.19.0 pre-alpha with no blockers.
- `bun tools/scripts/release/engine/prepare.script.ts --json` generates exact release notes and produces identical file bytes on the second run, with unchanged component versions and registry publication state.
- `bun test tools/scripts/release/engine/tests --bail` proves deterministic preparation, annotation and note links, and the exact offline candidate opens eleven release bodies containing a source link and reciprocal project and component links.
- `bun run validate` exits 0 before the canonical delivery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T09:39:06.208Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-20272b3d-all/work"}
