---
id: x-1c6e39f7
title: "Include production changes with plain commit subjects in generated changelogs"
kind: fix
status: review
type: proposal
track: distribution
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T10:47:10.701Z
---

# x-1c6e39f7 — Include production changes with plain commit subjects in generated changelogs

## goal

Generate complete project and component change notes for production commits whose subjects carry no conventional prefix.

## why

The exact v0.18.0 mechanical candidate omits consumer-visible fixes 57f05aec and 4138afc6 from both root notes and Core 0.9.2 notes. Each change is reachable within the release range and changes declared core production inputs. The shared formatter drops both because their truthful Git subjects use no conventional prefix. Other in-scope Preview production commits have the same omission. Published release notes use the exact generated changelog, so the existing historical fallback cannot recover them.

## non-goals

- Preserve the release version calculation, established conventional sections and maintenance exclusions, and already-tagged historical note bytes.
- Preserve the current production scope and release history anchoring; retain one generator for root and components.

## slices

- global_gate: none

### S1 — Render plain production subjects through the shared deterministic formatter
- **Status**: review
- **Files**: `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: e2e
- **Decisions**: Treat conventional features, fixes, performance, refactors and security as before. Classify other plain in-scope production subjects under Changed without guessing their SemVer impact. Preserve the existing exclusion of maintenance tags and Git-generated fixup/squash subjects. Reuse scoped Git history, deduplication and escaping for root and component outputs.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` proves plain production subjects, excluded docs/test history, unchanged conventional categories, and once-only escaping across generated root and component notes."
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` regenerates the owned 0.18.0 release candidate so root and Core sections include both original effective PDF version repairs, with unchanged component versions and a byte-identical repeat preparation."
  - "`bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @c64651e
- ledger: {"activeMs":111743,"agent":"gpt-6.2-sol","at":"2026-12-12T10:51:37.743Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1c6e39f7-S1/include-production-changes-with-plain-commit","wallMs":111743}
- shipped-in: `34ef72093c83`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @c64651e

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` proves plain production subjects, excluded docs/test history, unchanged conventional categories, and once-only escaping across generated root and component notes.
- `bun tools/scripts/release/engine/prepare.script.ts --json` regenerates the owned 0.18.0 release candidate so root and Core sections include both original effective PDF version repairs, with unchanged component versions and a byte-identical repeat preparation.
- `bun run typecheck` and `bun run validate` exit zero.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T10:47:14.863Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1c6e39f7-all/work"}
