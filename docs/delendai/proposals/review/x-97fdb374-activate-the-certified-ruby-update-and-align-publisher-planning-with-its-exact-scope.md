---
id: x-97fdb374
title: "Activate the certified Ruby update and align publisher planning with its exact scope"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:30:10.040Z
---

# x-97fdb374 — Activate the certified Ruby update and align publisher planning with its exact scope

## goal

Deliver the owner-approved Ruby 0.1.4 update through its protected publisher and identify eligible updates consistently in the operator.

## why

The owner authorized automatic per-component publication. The certified first-push catalog cannot accept a newer version. Combine x-359df112 and x-9b0cf22b and bind the independently qualified archive from promotion 102 before replacing the pre-alpha pin.

## non-goals

- No first-push replay, unqualified archive, registry write from a local machine, bypass of workflow protection or new SDK version.

## slices

- global_gate: none

### S1 — Bind the exact reviewed Ruby update and its shared planner
- **Status**: review
- **Files**: `releases/distribution.json`, `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`, `tools/scripts/package/registry-publication-plan.script.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `tools/scripts/package/ruby-registry-admission.script.ts`, `new:tools/scripts/package/ruby-publication-scope.service.ts`
- **Gate**: type
- **Decisions**: Preserve original bootstrap and require origin, SHA, matching worker and certified update scope on main. Keep protected recovery tied to the original promotion. Qualify new releases automatically without broadening the admitted historical tag.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts tools/scripts/package/registry-publication-plan.spec.ts tools/scripts/release/engine/tests/record-rubygems.spec.ts` and verify historical, absent, malformed and exact scope behavior."
  - "Run `bun run validate` and the release planner to confirm the package identity is unchanged. Record the protected workflow evidence independently after promotion."
- shipped-in: `b3b089d74786`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts tools/scripts/package/registry-publication-plan.spec.ts tools/scripts/release/engine/tests/record-rubygems.spec.ts` and verify historical, absent, malformed and exact scope behavior.
- Run `bun run validate` and the release planner to confirm the package identity is unchanged. Record the protected workflow evidence independently after promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":847483,"agent":"gpt-6.3-astra","at":"2026-12-29T15:30:20.763Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-97fdb374-all/ruby-certified-recovery","wallMs":8206483}
