---
id: x-a11c3fb7
title: "Attach the certified C and C++ SDK only when its independent core version is released"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:57:16.221Z
shipped-in:
  - "890af7b490f62033616cca945956aa2ac9e66863"
---

# x-a11c3fb7 — Attach the certified C and C++ SDK only when its independent core version is released

## goal

Run the existing native attachment workflow once for each eligible freshly certified core version through the normal release event.

## why

The current GitHub Release attachment publisher is protected and qualified for Linux x64 glibc. It is workflow_dispatch only and normal finish does not invoke it, so a newer core release can leave C and C++ reporting an older public archive even after crates.io qualifies.

## non-goals

- No scheduled publishing, additional platforms, registry uploads, production deployment, or binary files in Git.
- No replacement of an existing native release asset and no change to registry authorization.

## slices

- global_gate: none

### S1 — Bind the native attachment dispatch to the exact new core release
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `.github/workflows/publish-native-sdk.yml`, `docs/distribution.md`, `docs/delendai/PROJECT-POLICY.md`, `tools/scripts/package/native-sdk-release.script.ts`, `tools/scripts/package/native-sdk-release.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the existing authorized workflow and releaseAssets.nativeSdk configuration. Require a changed recorded core version, both project and core annotated tags peeled to the same exact current certified main merge, its exact promotion, matching expected_main from dispatch to workflow execution and idempotent run history.
Preserve exact manual recovery and a narrowly scoped release-only policy. Attach only the existing archive, signed evidence and checksum to the core component release. Keep the public native consumer matrix dependent on archive digest, attestation and independent C99 and C++11 ordinary-install evidence.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/native-sdk-release.spec.ts` for newly changed core, unchanged core, stale main, wrong tag and duplicate dispatch."
  - "Run `bun run typecheck` and `bun run validate`; do not launch the public workflow from tests."
- shipped-in: `890af7b490f6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 890af7b490f6, validate exit 0 and tests 154/154 claimed, no recorded run cited; acceptance 2/2: (1) 154 tests passed including new vs unchanged Core, stale main, wrong tag, duplicate dispatch, terminal retry and npm-only finish. Inspected shipped 890af7b490f6… (2) Typecheck on unchanged TS tree, validate and diff checks passed. No public workflow was launched. — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on 57664d890. Retained local test results. No public mutation.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/native-sdk-release.spec.ts` for newly changed core, unchanged core, stale main, wrong tag and duplicate dispatch.
- Run `bun run typecheck` and `bun run validate`; do not launch the public workflow from tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":636242,"agent":"gpt-6.2-sol","at":"2026-12-27T22:57:22.758Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-a11c3fb7-all/native-sdk-version-event","wallMs":3735242}
