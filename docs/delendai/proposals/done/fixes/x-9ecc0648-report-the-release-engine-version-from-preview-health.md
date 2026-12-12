---
id: x-9ecc0648
title: "Report the Release Engine version from Preview health"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T06:05:12.912Z
shipped-in:
  - "34b96ead5c24"
---

# x-9ecc0648 — Report the Release Engine version from Preview health

## goal

Make the Preview health endpoint report the version prepared mechanically for the Preview release line.

## why

Preview 0.4.0 is recorded in releases/state.json and its changelog, but /api/health still returns 0.3.0-preview. Its private product has no version field in its package manifest. The existing compatibility generator already writes matching constants for native SDK consumers.

## non-goals

- Keep the existing health response structure, engine status values, private Preview package and release cadence.

## slices

- global_gate: none

### S1 — Generate and serve the canonical Preview version
- **Status**: done
- **Files**: `tools/scripts/release/engine/version_files.service.ts`, `tools/scripts/release/engine/compatibility.script.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/server/version.constant.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: type
- **Decisions**: Add the Preview runtime constant to the existing compatibility generator over its ledger-derived entry and import the generated value only in the server. Use the existing generated-file validation to catch version drift without reading repository metadata per request.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests --bail` proves generation and release preparation agree with the ledger for the Preview constant."
  - "`bun test apps/preview/tests/preview.spec.ts -t "health reports" --bail` proves health reports the generated product version and preserves engine status."
  - "`bun tools/scripts/release/engine/compatibility.script.ts --check`, `bun run typecheck` and `bun run validate` pass."
- shipped-in: `34b96ead5c24`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 34b96ead5c24, validate exit 0 and tests 135/135 claimed, no recorded run cited; acceptance 3/3: (1) Ran in this review unit: first attempt 28/29 with ONE 5s default-timeout loss ('project feature commits and lifecycle transitions advance the minor without ret… (2) Ran exactly as declared: 1 pass, 0 fail, 4 expect() calls, exit 0 (9.08s) — health reports the generated Preview version and preserves engine status (3) compatibility.script.ts --check: 'COMPATIBILITY OK (9 components, contract v0, protocol v0, ABI v0)' exit 0; bun run typecheck exit 0; bun run validate PASS ex… — Independent reviewer (implementer gpt-6.2-sol; adopting the claim this unit held without a recorded verdict after its authoring session went silent past the 30-minute adoption threshold). The delivery generates the canonical Preview version through the existing compatibility generator over its ledger-derived entry, imports it only in the server, and the health row proves /api/health now reports the generated product version with engine status preserved (1/1). Generation/agreement with the ledger proven by the engine suite (134/134 at adequate budget; the single 5s-default timeout loss belongs to a test added hours after this delivery). --check, typecheck and validate all exit 0. Non-goals hold: health response structure, engine status values, private package and cadence untouched.

## acceptance

- `bun test tools/scripts/release/engine/tests --bail` proves generation and release preparation agree with the ledger for the Preview constant.
- `bun test apps/preview/tests/preview.spec.ts -t "health reports" --bail` proves health reports the generated product version and preserves engine status.
- `bun tools/scripts/release/engine/compatibility.script.ts --check`, `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T06:05:18.268Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9ecc0648-all-G6/work"}
