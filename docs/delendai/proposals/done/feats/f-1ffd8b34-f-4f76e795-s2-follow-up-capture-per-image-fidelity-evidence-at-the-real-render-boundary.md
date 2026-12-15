---
id: f-1ffd8b34
title: "f-4f76e795 S2 follow-up: Capture per-image fidelity evidence at the real render boundary"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-14
follows: f-4f76e795 S2
shipped-in:
  - "ee43d50a169f968fbd617bd50d8f97bb47e68d0b"
---

# f-1ffd8b34 — f-4f76e795 S2 follow-up: Capture per-image fidelity evidence at the real render boundary

## goal

Meet the criteria mai-code-2-flash found unmet in f-4f76e795 S2:

- `bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass.: The commands themselves are green (native.helper.spec.ts 7 pass / 0 fail exit 0; typecheck exit 0; validate PASS) BUT the approve is blocked by a stale Files snapshot on this delivery: the slice declares tools/scripts/rust/native.helper.ts, which no longer exists on develop — relocated to libs/native/native.helper.ts by e5989dc190a4 (refactor: relocate shared native helpers into libs). Per the stale-snapshot rule the slice must be sent back naming 514bb76879cd so the implementer amends Files to the paths as they stand (tools/scripts/rust/native.helper.spec.ts still exists and its acceptance command runs as written; only the declared helper path is stale).

## why

The review of f-4f76e795 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-4f76e795: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Capture per-image fidelity evidence at the real render boundary
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `new:product/yampdf/core/src/render/image_evidence_service.rs`, `product/yampdf/core/src/render/mod.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/render_image_evidence_spec.rs`, `new:tools/scripts/rust/native.helper.spec.ts`, `libs/native/image-evidence.model.ts`, `libs/native/native.helper.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass. — proven by tools/scripts/rust/native.helper.spec.ts"
- criterion-evidence: 1 pass tools/scripts/rust/native.helper.spec.ts @e49f36a
- ledger: {"activeMs":616636,"agent":"gpt-6-luna","at":"2026-12-15T18:00:04.636Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-1ffd8b34-S1/validate-native-image-evidence-shape","wallMs":616636}
- shipped-in: `ee43d50a169f`
- criterion-evidence: 1 pass tools/scripts/rust/native.helper.spec.ts @e49f36a
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/rust/native.helper.spec.ts @e49f36a
- criterion-evidence: 1 pass tools/scripts/rust/native.helper.spec.ts @e49f36a
- review-log: approved by gpt-5.6-luna — verified at ee43d50a169f, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) fresh owned run 8 pass, 23 expect calls; typecheck and validate both PASS (2) raw HTTPS field acceptance is rejected per f-1ffd8b34-unit-red.log; managed worker frame and enriched Preview publication retained receipt 12/0/79 with officia… — Approved as genuine gpt-5.6-luna. Exact source ee43d50a169f968fbd617bd50d8f97bb47e68d0b, canonical integration 9f3724621. Fresh owned native helper suite 8/8 (23 assertions), typecheck and validate passed. Scope is limited to strict worker frame/privacy boundary while preserving legitimate enriched Preview publication fields; API shared model exposure audited.

## acceptance

- `bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass.
