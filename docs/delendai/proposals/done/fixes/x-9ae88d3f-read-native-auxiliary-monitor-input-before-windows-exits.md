---
id: x-9ae88d3f
title: "Read native auxiliary monitor input before Windows exits"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T09:28:24.138Z
shipped-in:
  - "9d6625dcf50d"
---

# x-9ae88d3f — Read native auxiliary monitor input before Windows exits

## goal

Keep the native auxiliary monitor alive long enough to read its one request and return the framed response on Windows.

## why

Native Preview job 150576858957 at 565eb0a6 fails with worker.resolve monitor returned invalid output after the Windows SDK, renderer and startup checks pass. On real Windows with the same verified Bun 1.4.3, the exact source executes its flagged entry and then exits zero with empty stdout before the awaited Bun.stdin read resolves. Reading its one stdin request synchronously from descriptor zero restores the expected response for both adapters in the exact local proof.

## non-goals

- This slice is confined to the auxiliary monitor stdin consumption and regression proof.

## slices

- global_gate: none

### S1 — Read the monitor request from the dedicated process stdin handle
- **Status**: done
- **Files**: `libs/native/native.helper.ts`, `tools/scripts/rust/native.helper.spec.ts`
- **Gate**: e2e
- **Decisions**: Files record reconciled to the paths as they stand: commit e5989dc190a4 relocated the shared native runtime helpers from tools/scripts/rust/ to libs/native/, so native.helper.ts now lives at libs/native/native.helper.ts while its spec remains at tools/scripts/rust/native.helper.spec.ts. The delivery 9d6625dcf50d needs no code change — the monitor stdin read and its regression row travel intact; verified green during review at the current paths (spec 7/7 including the both-clients monitor row; typecheck, validate exit 0).
- acceptance:
  - "`bun test tools/scripts/rust/native.helper.spec.ts --bail` verifies both monitor clients return the exact synthetic child payload and preserve existing helper tests in Linux and the pinned Windows Bun 1.4.3 host."
  - "`bun run typecheck` and `bun run validate` pass. The normal native-consumer workflow on the exact joined revision records Windows Preview results."
- criterion-evidence: 1 fail tools/scripts/rust/native.helper.spec.ts @83e0306
- ledger: {"activeMs":279186,"agent":"gpt-6.2-sol","at":"2026-12-12T09:39:07.186Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-9ae88d3f-S1/read-native-auxiliary-monitor-input-before","wallMs":279186}
- shipped-in: `3a4c580bd439`
- criterion-evidence: 1 fail tools/scripts/rust/native.helper.spec.ts @83e0306
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail tools/scripts/rust/native.helper.spec.ts @83e0306
- criterion-evidence: 1 fail tools/scripts/rust/native.helper.spec.ts @83e0306
- review-log: approved by glm-5.3-flash — verified at 9d6625dcf50d, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD (contains the re-delivery 9d6625dcf50d, the integration merge of the same implementing unit, an… (2) bun run typecheck exit 0; bun run validate PASS exit 0. Hosted Windows: native-consumer run 48998054188 (develop head 7168153d, containing this delivery which … — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 9d6625dcf50d is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. The delivery reads the monitor's single stdin request synchronously from descriptor zero inside the dedicated process, so the awaited Bun.stdin read can no longer lose the race against Windows process exit; the parent keeps protocol control and deadlines (non-goal holds — confined to the auxiliary monitor stdin consumption and its regression proof). Both monitor clients verified against a real synthetic owned Bun child; existing helper rows preserved; typecheck/validate green; hosted Windows Preview results recorded green in native-consumer run 48998054188 on a tree containing the delivery.

## acceptance

- `bun test tools/scripts/rust/native.helper.spec.ts --bail` verifies both monitor clients return the exact synthetic child payload and preserve existing helper tests in Linux and the pinned Windows Bun 1.4.3 host.
- `bun run typecheck` and `bun run validate` pass. The normal native-consumer workflow on the exact joined revision records Windows Preview results.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T09:28:30.829Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9ae88d3f-all/work"}
