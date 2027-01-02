---
id: x-f1f33fde
title: "Fingerprint target-qualified native compiler overrides"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.50
createdAt: 2026-12-28T06:21:30.346Z
shipped-in:
  - "dbc6e6c3bda742ab67ea9ee14615a7833f8fcddc"
---

# x-f1f33fde — Fingerprint target-qualified native compiler overrides

## goal

Distinguish local Cargo caches when target-qualified native compiler settings change.

## why

Independent review of r-869cd491 identified target-qualified cc-rs variables used by the worker workflow that are omitted from the owned target cache identity.

## non-goals

- Keep the existing cache lifecycle, artifact paths, and hosted target handling.

## slices

- global_gate: none

### S1 — Include target-qualified native compiler overrides in the existing key
- **Status**: done
- **Files**: `tools/scripts/rust/cargo-cache.service.ts`, `tools/scripts/rust/cargo-cache.spec.ts`
- **Gate**: none
- **Decisions**: Reuse the existing stable sorted fingerprint. Limit the pattern to native compiler variables, including cc-rs target-specific and host/target forms.
- acceptance:
  - "Run `bun test tools/scripts/rust/cargo-cache.spec.ts` to verify target-qualified compiler settings and unrelated metadata."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `dbc6e6c3bda7`
- ledger: {"activeMs":100107,"agent":"gpt-6.2-sol","at":"2026-12-28T06:24:21.107Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-f1f33fde-S1/fingerprint-target-qualified-native-compiler","wallMs":100107}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/rust/cargo-cache.spec.ts @dbc6e6c
- review-log: approved by gpt-6.3-astra — verified at dbc6e6c3bda7, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) cargo-cache tests passed with target-specific CC, CFLAGS, AR and RANLIBFLAGS and HOST_CXX/TARGET_CPPFLAGS. Inspected NATIVE_OVERRIDE and unrelated metadata cov… (2) Typecheck and validate passed at 0b79d0786. — Reviewed implementation and focused test results in g14-focused.log at 0b79d0786. Four pass, 58 assertions. Broader suite has seven pass and unrelated opt-in toolbox skip. See release-0.77.0/g14-tools.log and g14-gate.log.

## acceptance

- Run `bun test tools/scripts/rust/cargo-cache.spec.ts` to verify target-qualified compiler settings and unrelated metadata.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T06:21:34.940Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-f1f33fde-all/cargo-target-native-compiler"}
