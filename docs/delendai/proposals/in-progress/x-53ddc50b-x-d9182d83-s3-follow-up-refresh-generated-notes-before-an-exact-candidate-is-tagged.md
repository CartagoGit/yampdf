---
id: x-53ddc50b
title: "x-d9182d83 S3 follow-up: Refresh generated notes before an exact candidate is tagged"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-11
follows: x-d9182d83 S3
---

# x-53ddc50b — x-d9182d83 S3 follow-up: Refresh generated notes before an exact candidate is tagged

## goal

Deliver x-d9182d83 S3, which was added while x-d9182d83 was in review:

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves added candidate fixes refresh existing untagged project and component blocks exactly once while preserving unrelated Unreleased text and older releases.: S3 was added while x-d9182d83 was in review
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves tagged sections remain byte-identical and a second identical prepare is idempotent.: S3 was added while x-d9182d83 was in review
- `bun run validate` confirms versions, compatibility and publication records remain consistent.: S3 was added while x-d9182d83 was in review

## why

A proposal in review never returns to work: x-d9182d83 S3 is delegated here (follow-up), so the rest of x-d9182d83 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-d9182d83: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Refresh generated notes before an exact candidate is tagged
- **Status**: pending
- **Files**: `new:tools/scripts/release/engine/changelog-section.service.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts` proves added candidate fixes refresh existing untagged project and component blocks exactly once while preserving unrelated Unreleased text and older releases."
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts` proves tagged sections remain byte-identical and a second identical prepare is idempotent."
  - "`bun run validate` confirms versions, compatibility and publication records remain consistent."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @f5d547d
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/project-changelog.spec.ts @f5d547d

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves added candidate fixes refresh existing untagged project and component blocks exactly once while preserving unrelated Unreleased text and older releases.
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves tagged sections remain byte-identical and a second identical prepare is idempotent.
- `bun run validate` confirms versions, compatibility and publication records remain consistent.
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts` proves added candidate fixes refresh existing untagged project and component blocks exactly once while preserving unrelated Unreleased text and older releases.
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts` proves tagged sections remain byte-identical and a second identical prepare is idempotent.
- `bun run validate` confirms versions, compatibility and publication records remain consistent.
