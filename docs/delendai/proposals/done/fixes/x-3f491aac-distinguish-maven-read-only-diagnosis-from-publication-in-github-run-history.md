---
id: x-3f491aac
title: "Distinguish Maven read-only diagnosis from publication in GitHub run history"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:12:01.305Z
shipped-in:
  - "75cd1bfa74f859b3988bc757ffab1052c2289545"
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
- **Status**: done
- **Files**: `.github/workflows/publish-maven.yml`, `tools/scripts/release/engine/tests/record-maven.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-maven.spec.ts tools/scripts/package/maven-diagnostic.spec.ts` and show a successful diagnostic run does not suppress the publisher while an existing successful publisher still does."
- shipped-in: `75cd1bfa74f8`
- ledger: {"activeMs":105146,"agent":"gpt-6.2-sol","at":"2026-12-27T14:15:40.146Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aac-S1/maven-mode-in-run-title","wallMs":105146}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-maven.spec.ts,tools/scripts/package/maven-diagnostic.spec.ts @1cac981
- review-log: approved by gpt-6.3-astra — verified at 75cd1bfa74f8, validate exit 0 and tests 82/82 claimed, no recorded run cited; acceptance 1/1: (1) The record-maven and diagnostic tests passed including diagnostic vs publisher workflow titles and duplicate run admission. Checked the publish-maven workflow … — Reviewed the shipped change and current CI workflow. 82 distinct package tests verified. 81 host passes, one missing JDK tool covered in the isolated offline toolbox with all nine Maven cases passing. No registry writes.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-maven.spec.ts tools/scripts/package/maven-diagnostic.spec.ts` and show a successful diagnostic run does not suppress the publisher while an existing successful publisher still does.
