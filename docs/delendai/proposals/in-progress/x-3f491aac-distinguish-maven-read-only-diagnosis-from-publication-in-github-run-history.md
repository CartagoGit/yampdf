---
id: x-3f491aac
title: "Distinguish Maven read-only diagnosis from publication in GitHub run history"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:12:01.305Z
---

# x-3f491aac — Distinguish Maven read-only diagnosis from publication in GitHub run history

## goal

Keep the Maven publisher able to dispatch the correct certified package after a read-only diagnosis.

## why

publish-maven.yml hardcodes the publish run title for both dispatch modes. The orchestrator uses the title to detect already completed publication runs, so a successful diagnosis can suppress a real publication.

## non-goals

- Do not upload to Central or retry the failed deployment. Keep the existing publisher and diagnostic authority guards.

## slices

- global_gate: none

### S1 — Give diagnostic runs a distinct title and verify publisher selection
- **Status**: pending
- **Files**: `.github/workflows/publish-maven.yml`, `tools/scripts/release/engine/tests/record-maven.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-maven.spec.ts tools/scripts/package/maven-diagnostic.spec.ts` and show a successful diagnostic run does not suppress the publisher while an existing successful publisher still does."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-maven.spec.ts,tools/scripts/package/maven-diagnostic.spec.ts @1cac981

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-maven.spec.ts tools/scripts/package/maven-diagnostic.spec.ts` and show a successful diagnostic run does not suppress the publisher while an existing successful publisher still does.
