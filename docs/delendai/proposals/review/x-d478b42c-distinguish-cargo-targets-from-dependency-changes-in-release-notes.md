---
id: x-d478b42c
title: "Distinguish Cargo targets from dependency changes in release notes"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:32:46.722Z
---

# x-d478b42c — Distinguish Cargo targets from dependency changes in release notes

## goal

Calculate Rust dependency change evidence from dependency-bearing Cargo fields and the lockfile, and regenerate the untagged 0.45.0 candidate notes.

## why

The candidate core changelog reports changed dependencies when the only manifest changes since v0.44.0 are its own version and a new bin target. Publishing would freeze that misleading entry.

## non-goals

- No changes to tagged changelogs, registry publications or lifecycle stage.
- No change to the full packaged artifact fingerprint or coverage of true dependency and lockfile changes.

## slices

- global_gate: none

### S1 — Project real Cargo dependency data and refresh the untagged notes
- **Status**: review
- **Files**: `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`, `product/yampdf/core/CHANGELOG.md`
- **Gate**: none
- **Decisions**: For Cargo manifests, retain dependency tables, target-specific requirements, feature wiring and dependency overrides in the dependency fingerprint. Keep package-target declarations in normal package inputs. Keep the existing lockfile projection and fall back to the original manifest hash for malformed TOML. Regenerate the untagged changelog with the engine.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts` for bin-only, actual dependency and lockfile changes."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, check core 0.17.0 notes omit the false dependency line, and verify versions and receipts are unchanged."
- shipped-in: `ea7fadce897f`
- ledger: {"activeMs":100766,"agent":"gpt-6.2-sol","at":"2026-12-27T19:39:12.766Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d478b42c-S1/rust-dependency-notes","wallMs":100766}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/fingerprint.spec.ts,tools/scripts/release/engine/tests/project-changelog.spec.ts,tools/scripts/release/engine/tests/baseline.spec.ts @7e7a35e

## acceptance

- Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts` for bin-only, actual dependency and lockfile changes.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, check core 0.17.0 notes omit the false dependency line, and verify versions and receipts are unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:32:53.992Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-d478b42c-all/work"}
