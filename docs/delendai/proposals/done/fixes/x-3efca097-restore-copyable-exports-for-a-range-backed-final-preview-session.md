---
id: x-3efca097
title: "Restore copyable exports for a range-backed final Preview session"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T20:34:34.647Z
shipped-in:
  - "d31435e4d094"
---

# x-3efca097 — Restore copyable exports for a range-backed final Preview session

## goal

After reloading a high-volume Preview, restore the Summary code, clipboard and bundle for the same final publication while continuing to stream bounded PDF ranges.

## why

The high-volume 400,000-page browser test proves exact range PDF identity, reload geometry and canvas limits. The range restore branch returns before the byte-backed restore logic hydrates final source state and renders the Summary. The session endpoint already supplies the immutable job and selected stylesheet. This leaves Copy disabled and the bundle missing on reload even when the exact PDF is downloadable.

## non-goals

- Reading the entire range-backed PDF to hydrate Summary
- Recomputing a different job from the editor draft
- Changing the generated file, page limit, or export schema

## slices

- global_gate: none

### S1 — Reuse final source hydration for both publication transports
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Share the final state restoration path using the persisted final job, selected stylesheet and revision. Keep range activation tied to its immutable publication; no full PDF bytes are required for Summary. Preserve previous-final provenance on reload and avoid stale editor draft data.
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern=400000 --bail` proves the same copyable code and ZIP assets before and after reload, open/download digest identity, and a bounded range viewer."
  - "`bun run validate` passes."
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern=2000-page\ viewer --bail` proves that ordinary buffered repeats reload through the byte transport with their exact Summary and current provenance."
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @d2c035f
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @d2c035f
- ledger: {"activeMs":326257,"agent":"gpt-6.2-sol","at":"2026-12-12T20:44:42.257Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3efca097-S1/restore-copyable-exports-for-a-range-backed","wallMs":326257}
- shipped-in: `790b71b273a9`
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @d2c035f
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @d2c035f
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @d2c035f
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @d2c035f
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @d2c035f
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @d2c035f
- review-log: approved by glm-5.3-flash — verified at d31435e4d094, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in this review unit at its current HEAD, which contains the re-delivery d31435e4d094 (the integration merge of the same implementing un… (2) bun run validate PASS, exit 0 in this review unit (3) Ran exactly as declared: 1 pass, 0 fail, 19 expect() calls, exit 0 (21.00s) — ordinary buffered repeats still reload through the byte transport with exact Summ… — Independent reviewer (implementer gpt-6.2-sol; implementing unit primary gpt-6-luna). The re-delivery d31435e4d094 is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. The delivery shares the final source hydration path across both publication transports: after reloading a range-backed final, the Summary code, clipboard and bundle are restored from the persisted final job, selected stylesheet and revision — no full-PDF read, no recomputation from the editor draft, provenance kept (non-goals hold). The range branch keeps its immutable-publication activation and bounded streaming. All three declared gates green in this unit.

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=400000 --bail` proves the same copyable code and ZIP assets before and after reload, open/download digest identity, and a bounded range viewer.
- `bun run validate` passes.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=2000-page\ viewer --bail` proves that ordinary buffered repeats reload through the byte transport with their exact Summary and current provenance.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T20:34:40.194Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3efca097-all/work"}
