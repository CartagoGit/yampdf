---
id: x-f59a4559
title: "x-f85b59bb S1 follow-up: Use the platform worker filename for both installed Java locations"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-13
follows: x-f85b59bb S1
---

# x-f59a4559 — x-f85b59bb S1 follow-up: Use the platform worker filename for both installed Java locations

## goal

Meet the criteria mai-code-2-flash found unmet in x-f85b59bb S1:

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` passes the existing Java consumer contract and verifies default names and override precedence in the offline toolbox.: Ran once in G11; it reached Java startup but failed in YamPdfClient.resolveWorker with ENGINE_UNAVAILABLE because product/yampdf/core/target/release/yampdf-worker is absent. Neither yampdf-worker nor yampdf-worker.exe exists in G11, so default names and override precedence could not execute.

## why

The review of x-f85b59bb S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-f85b59bb: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Use the platform worker filename for both installed Java locations
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `product/yampdf/bindings/java/README.md`, `.github/workflows/native-consumer.yml`, `tools/scripts/package/java-sdk-smoke.script.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --source` passes the existing Java consumer contract and verifies default names and override precedence in the offline toolbox. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":271892,"agent":"gpt-6-luna","at":"2026-12-14T12:09:00.892Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-f59a4559-S1/x-f85b59bb-s1-follow-up-use-the-platform-worker","wallMs":271892}
- shipped-in: `04e8b31412f7`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` passes the existing Java consumer contract and verifies default names and override precedence in the offline toolbox.
