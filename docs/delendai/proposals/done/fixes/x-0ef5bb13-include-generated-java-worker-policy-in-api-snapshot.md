---
id: x-0ef5bb13
title: "Include generated Java worker policy in API snapshot"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:32:33.790Z
shipped-in:
  - "76f602da3e8d"
---

# x-0ef5bb13 — Include generated Java worker policy in API snapshot

## goal

Make the offline Java API snapshot compile the generated worker environment source closure.

## why

The snapshot javac command omits WorkerEnvironmentConstant.java although WorkerTransportService references it.

## non-goals

- No Java API change
- No registry publication

## slices

- global_gate: none

### S1 — Complete Java snapshot source closure
- **Status**: done
- **Files**: `tools/scripts/release/engine/sdk-api-snapshot.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` passes in the pinned offline toolbox with the generated Java worker policy source included."
- shipped-in: `76f602da3e8d`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 76f602da3e8d, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) ran it once in the review worktree, exit 0: javac 0 warnings / 0 errors, ApiSnapshot produced its snapshot, /opt/yampdf/java/jackson-core.jar OK; commit 76f602… — Gate is this single script; exit 0 observed once. The counters record that one gate command, not a test suite.

## acceptance

- `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` passes in the pinned offline toolbox with the generated Java worker policy source included.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":149000,"agent":"gpt-5.6-luna","at":"2026-12-14T14:32:38.200Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-0ef5bb13-all/java-snapshot-closure","wallMs":149000}
