---
id: f-1ffd8b34
title: "f-4f76e795 S2 follow-up: Capture per-image fidelity evidence at the real render boundary"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-14
follows: f-4f76e795 S2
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
- **Status**: review
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `new:product/yampdf/core/src/render/image_evidence_service.rs`, `product/yampdf/core/src/render/mod.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/render_image_evidence_spec.rs`, `new:tools/scripts/rust/native.helper.spec.ts`, `libs/native/image-evidence.model.ts`, `libs/native/native.helper.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass. — proven by tools/scripts/rust/native.helper.spec.ts"
- criterion-evidence: 1 pass tools/scripts/rust/native.helper.spec.ts @e49f36a
- ledger: {"activeMs":616636,"agent":"gpt-6-luna","at":"2026-12-15T18:00:04.636Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-1ffd8b34-S1/validate-native-image-evidence-shape","wallMs":616636}
- shipped-in: `ee43d50a169f`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/rust/native.helper.spec.ts @e49f36a

## acceptance

- `bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass.
