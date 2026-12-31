---
id: x-e9a16b82
title: "Observe accepted Maven deployments long enough for public index propagation"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:05:55.997Z
shipped-in:
  - "63ddaf9a571ad3ae2c7da893e41b6e1ae82c43d3"
---

# x-e9a16b82 — Observe accepted Maven deployments long enough for public index propagation

## goal

Verify a single accepted Maven Central deployment when public index propagation exceeds five minutes.

## why

Java 0.3.6 was accepted and the four certified archives became public after the protected run timed out observing the deployment.

## non-goals

- No repeated registry writes, changed certification, widened credential scope, or settings changes.

## slices

- global_gate: none

### S1 — Use a bounded ten-minute observation budget for an already submitted deployment
- **Status**: done
- **Files**: `tools/scripts/package/maven-publication.service.ts`, `tools/scripts/package/maven-publication.spec.ts`
- **Gate**: type
- **Decisions**: Allow five more minutes of read-only status polling after upload within the existing publish job timeout. Keep the saved submitted journal, exact archive checks, and immediate failures for invalid states or conflicting artifacts.
- acceptance:
  - "Run `bun test tools/scripts/package/maven-publication.spec.ts` with delayed propagation beyond thirty polls and bounded pending exhaustion."
  - "Run `bun run validate`."
- shipped-in: `63ddaf9a571a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 63ddaf9a571a, validate exit 0 and tests 82/82 claimed, no recorded run cited; acceptance 2/2: (1) Maven publication tests passed locally and all nine passed in isolated toolbox. Replayed visibility after 34 polls, bounded pending exhaustion and no repeated … (2) bun run validate passed. — Reviewed the shipped change and current CI workflow. 82 distinct package tests verified. 81 host passes, one missing JDK tool covered in the isolated offline toolbox with all nine Maven cases passing. No registry writes.

## acceptance

- Run `bun test tools/scripts/package/maven-publication.spec.ts` with delayed propagation beyond thirty polls and bounded pending exhaustion.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":116000,"agent":"gpt-6.2-sol","at":"2026-12-28T02:06:03.282Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-e9a16b82-all/maven-index-observation","wallMs":116000}
