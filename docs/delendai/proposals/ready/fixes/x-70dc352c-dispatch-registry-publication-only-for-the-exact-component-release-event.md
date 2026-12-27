---
id: x-70dc352c
title: "Dispatch registry publication only for the exact component release event"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:15:18.561Z
---

# x-70dc352c — Dispatch registry publication only for the exact component release event

## goal

Keep ordinary non-npm publishing bound to the registry component version newly released at the exact certified main merge.

## why

An ordinary finish currently looks up any carried unrecorded component tag and queues its older package from an unrelated project release. The owner requires version-event publication and verified first packages before alpha.

## non-goals

- No registry writes, public tag changes, scheduled publishing, or changes to the isolated PHP candidate.
- No automatic recovery of carried components or new alpha gate implementation in this slice.

## slices

- global_gate: none

### S1 — Guard exact component dispatch and state the alpha prerequisite
- **Status**: pending
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/record-maven.spec.ts`, `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`
- **Gate**: none
- **Decisions**: Require each ordinary non-npm dispatch to match a version change relative to the prior recorded release and an annotated component tag resolving to the exact newly finished live main. Preserve recorded/active deduplication, explicit historical bootstrap and certified recovery routes, terminal retry semantics, npm routing, and conditional Composer and Go tags. Record the event-only owner policy and link the existing public-distribution acceptance for alpha.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/record-maven.spec.ts` with unrelated carried and historical source rejections, exact new component dispatch and existing retry/deduplication behavior."
  - "Run `bun run validate` and verify the release policy distinguishes artifacts, public installation evidence, and component event dispatch."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/record-maven.spec.ts` with unrelated carried and historical source rejections, exact new component dispatch and existing retry/deduplication behavior.
- Run `bun run validate` and verify the release policy distinguishes artifacts, public installation evidence, and component event dispatch.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:15:34.286Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-70dc352c-all-G4/version-event-registry-dispatch"}
