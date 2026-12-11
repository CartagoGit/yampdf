---
id: x-35173aa5
title: "x-d9182d83 S4 follow-up: Keep a first component changelog identical after preparation retries"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-11
follows: x-d9182d83 S4
---

# x-35173aa5 — x-d9182d83 S4 follow-up: Keep a first component changelog identical after preparation retries

## goal

Deliver x-d9182d83 S4, which was added while x-d9182d83 was in review:

- The first version rendered into a header-only component changelog is byte-identical after refreshing the same version and body.: S4 was added while x-d9182d83 was in review
- The exact v0.14.0 preparation run twice produces the same tracked patch, including the first Java 0.1.0 changelog.: S4 was added while x-d9182d83 was in review

## why

A proposal in review never returns to work: x-d9182d83 S4 is delegated here (follow-up), so the rest of x-d9182d83 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-d9182d83: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Keep a first component changelog identical after preparation retries
- **Status**: done
- **Files**: `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/changelog-section.service.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The first version rendered into a header-only component changelog is byte-identical after refreshing the same version and body. — proven by tools/scripts/release/engine/tests/release_gates.spec.ts"
  - "The exact v0.14.0 preparation run twice produces the same tracked patch, including the first Java 0.1.0 changelog. — proven by tools/scripts/release/engine/tests/release_gates.spec.ts"
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @bcd76ff
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/release_gates.spec.ts @bcd76ff
- ledger: {"activeMs":110756,"agent":"gpt-6.2-sol","at":"2026-12-11T13:34:16.756Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-35173aa5-S1/preserve-initial-changelog-on-retry","wallMs":110756}
- shipped-in: `bcd76fffea57`

### S2 — Exclude the crate own Cargo.lock version from dependency fingerprints
- **Status**: pending
- **Files**: `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Normalize only the local crate entry identified by the Rust component manifest. Preserve every actual dependency version, source, checksum and feature change. Repeating release preparation must not invent a dependency change for the new component version.
- acceptance:
  - "The regression in `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` proves that only a crate own version bump in Cargo.lock preserves the dependency fingerprint, while a genuine dependency change still alters it. Version preparation for v0.14.1 is byte-idempotent with exact component versions."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/fingerprint.spec.ts @38cbfc3
- ledger: {"activeMs":31291,"agent":"gpt-6.2-sol","at":"2026-12-11T15:32:32.291Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-35173aa5-S2/normalize-crate-own-lock-version","wallMs":31291}
- shipped-in: `38cbfc36606a`

## acceptance

- The first version rendered into a header-only component changelog is byte-identical after refreshing the same version and body.
- The exact v0.14.0 preparation run twice produces the same tracked patch, including the first Java 0.1.0 changelog.
- The regression in `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` proves that only a crate own version bump in Cargo.lock preserves the dependency fingerprint, while a genuine dependency change still alters it. Version preparation for v0.14.1 is byte-idempotent with exact component versions.
