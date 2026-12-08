---
id: f-5f1cf4bb
title: "Release planning runs through delendai's per-component versioning"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-08
delendai-version: 0.4.9
createdAt: 2026-12-08T04:39:54.911Z
last-transition-id: 1ef5dc1c-c2fd-42d6-b99e-be6ef5dd35b4
last-correlation-id: 1ef5dc1c-c2fd-42d6-b99e-be6ef5dd35b4
last-transition-from: in-progress
last-transition-at: 2026-12-08T04:45:07.059Z
shipped-in:
  - "c47515aa7be9f675b26bbd23f9a3dc6e2e04e2e4"
---

# f-5f1cf4bb — Release planning runs through delendai's per-component versioning

## goal

`bun run release:plan` asks delendai's changelog plugin (strategy components, directory releases) and gives the same bumps, rules and publish order as the release engine, which keeps reading the same registry.

## why

The release engine and delendai's per-component versioning decide the same thing from the same registry; one source of truth means the project reads its plan from the plugin every project gets, while CI keeps the engine until delendai runs there.

## non-goals

- Removing the release engine: release.script.ts, record/prepare, validate and the CI workflows keep using it.
- Changing any component's version or publishing anything.

## slices

- global_gate: none

### S1 — Registry contracts may be a list and release:plan asks delendai
- **Status**: done
- **Files**: `delendai.config.json`, `package.json`, `releases/components.json`, `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: none
- **Decisions**: A contract is a path or a list of paths; core lists the job schema and the transport, the bindings and the preview list the transport, so every hash stays what it was. release:plan stays on the engine (CI, docs and proposals in review read its baselines); release:plan:delendai asks the plugin.
- acceptance:
  - "`bun test tools/scripts/release/engine` passes"
  - "`bun run release:plan:delendai` and `bun run release:plan` decide the same bumps, rules and publish order"
  - "`bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` proves a list contract hashes every listed path and a one-path list hashes as the path"
  - "`bun run validate` exits 0"
- ledger: {"activeMs":204882,"agent":"claude-opus-5-5","at":"2026-12-08T04:45:06.882Z","generation":1,"models":[{"model":"claude-opus-5-5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-opus-5-5/f-5f1cf4bb-S1/release-planning-runs-through-delendai-s-per","wallMs":204882}
- shipped-in: `b08852fd89a2`
- review-state: done
- review-implementer: claude-opus-5-5
- review-reviewer: minimax-m3.1-flash
- review-log: approved by minimax-m3.1-flash — verified at c47515aa7be9, validate exit 0 and tests 78/78 claimed, no recorded run cited; acceptance 4/4: (1) 78 pass / 0 fail / 338 expectations, exit 0, run in the review unit (2) both run; same bumps (core 0.1.1->0.2.0, ts 0.2.1->0.3.0, python 0.2.1->0.3.0, php 0.1.1->0.2.0, preview 0.0.0->0.0.0 held), same rule on every component (cont… (3) 10 pass / 0 fail, exit 0; the added test asserts a one-path LIST hashes identically to the bare path, a wider list hashes DIFFERENTLY (so a second listed path … (4) PASS, exit 0 — Reviewed as an independent reviewer (not the implementer, claude-opus-5-5). Audited the slice's delivering merge c47515a and its shipped-in b08852fd89a2, which touch exactly the six declared files and no others.

The slice's own stated invariant "every hash stays what it was" holds, and I checked it rather than taking it: I recomputed every component's contract fingerprint with the PRE-slice algorithm and the pre-slice registry (contract as a string) and with the delivered algorithm and the current registry (contract as a list), at HEAD and at the v0.6.0 baseline. All five components hash the SAME under both, at both revisions. The list support is a pure refactor of how the contract is declared.

Non-goals hold: the release engine is not removed (tools/scripts/release/engine/ and release.script.ts are all present), validate still points release:plan at the engine script (validate.script.ts:369), both workflows still run the engine's suite (pr.yml:90, nightly.yml:65), and releases/state.json is untouched by the slice, so no component's version changed and nothing is published.

No blocking finding. One observation for the record, outside this slice: the PHP suite's pre-existing check "the timeout kills the worker's WHOLE TREE: the child N must be gone" failed once under load in ~6 runs; it is a racy process-teardown check, not related to this slice, and deserves its own proposal.

## acceptance

- `bun test tools/scripts/release/engine` passes
- `bun run release:plan:delendai` and `bun run release:plan` decide the same bumps, rules and publish order
- `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` proves a list contract hashes every listed path and a one-path list hashes as the path
- `bun run validate` exits 0

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"claude-opus-5-5","at":"2026-12-08T04:39:57.946Z","generation":1,"models":[{"model":"claude-opus-5-5","role":"primary"}],"phase":"create","unit":"wip/create/claude-opus-5-5/f-5f1cf4bb-all/release-plan-via-delendai"}
