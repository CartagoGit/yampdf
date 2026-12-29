---
id: x-70dc352c
title: "Dispatch registry publication only for the exact component release event"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:15:18.561Z
shipped-in:
  - "7051549e131159e4736357b93a013df0e8a5569f"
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
- **Status**: done
- **Files**: `.github/workflows/publish-crates.yml`, `.github/workflows/publish-maven.yml`, `.github/workflows/publish-nuget.yml`, `.github/workflows/publish-pypi.yml`, `.github/workflows/registry-candidate.yml`, `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/release/engine/tests/record-maven.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/release.script.ts`
- **Gate**: none
- **Decisions**: Share expected_main through the existing reusable registry candidate and keep npm and resolver alias qualification unchanged.
- acceptance:
  - "An ordinary finish dispatches each authorized independent package only when its new annotated component tag and promotion identify the exact live main merge."
  - "A stale branch dispatch or mismatched component provenance fails before candidate staging and publisher credentials. Intentional historical recovery continues to use the protected exact-tag workflow."
  - "Hourly execution only prepares or verifies publication evidence. Alpha eligibility links to f-3201dc8b distribution evidence."
- shipped-in: `15fb854caff9`
- ledger: {"activeMs":324315,"agent":"gpt-6.2-sol","at":"2026-12-27T22:26:56.315Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-70dc352c-S1/version-event-registry-dispatch","wallMs":324315}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 7051549e1311, validate exit 0 and tests 108/109 claimed, no recorded run cited; acceptance 3/3: (1) release_gates.spec.ts passes Python, crates, and NuGet dispatch cases asserting exact main tag, promotion, new version, and expected_main. Java uses shared dis… (2) registry-publication-workflows.spec.ts passes expected_main==GITHUB_SHA vs stale SHA tests and source audit; registry-candidate workflow guards event SHA befor… (3) Reviewed policy/distribution diff: dispatch remains inside finish; policy retains hourly preparation/verification-only language and alpha entry points to f-320… — Focused command: bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/record-maven.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts; 108 pass, 1 skipped (core provider parser dependency unavailable), 0 fail.

## acceptance

- An ordinary finish dispatches each authorized independent package only when its new annotated component tag and promotion identify the exact live main merge.
- A stale branch dispatch or mismatched component provenance fails before candidate staging and publisher credentials. Intentional historical recovery continues to use the protected exact-tag workflow.
- Hourly execution only prepares or verifies publication evidence. Alpha eligibility links to f-3201dc8b distribution evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:15:34.286Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-70dc352c-all-G4/version-event-registry-dispatch"}
