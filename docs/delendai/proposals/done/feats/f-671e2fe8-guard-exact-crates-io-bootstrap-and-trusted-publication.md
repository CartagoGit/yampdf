---
id: f-671e2fe8
title: "Guard exact crates.io bootstrap and trusted publication"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:46:13.616Z
shipped-in:
  - "271d7bedc42dedd490db25923f04b5e2b0aa0c65"
---

# f-671e2fe8 — Guard exact crates.io bootstrap and trusted publication

## goal

Publish the exact certified Rust crate via a restricted first-publication token and later OIDC, with anonymous byte verification and distinct consumer proof.

## why

Owner authorized crates.io and configured CARGO_REGISTRY_TOKEN. Historical core/v0.15.0 was certified by PR75; read-only rehearsal 50680797266 passed.

## non-goals

- No registry writes or credential access in implementation or tests.
- No release version changes, tag changes, or GitHub Releases uploads.

## slices

- global_gate: none

### S1 — Exact crate protocol and publication workflow
- **Status**: done
- **Files**: `new:tools/scripts/package/crates-publication.service.ts`, `new:tools/scripts/package/crates-publication.script.ts`, `new:tools/scripts/package/crates-publication.spec.ts`, `.github/workflows/publish-crates.yml`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `releases/distribution.json`, `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`, `new:tools/scripts/release/engine/record-crates.script.ts`, `new:tools/scripts/release/engine/tests/record-crates.spec.ts`, `new:tools/scripts/release/engine/registry-workflow-artifact.service.ts`, `tools/scripts/release/engine/record-pypi.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Use normalized Cargo.toml and README from exact admitted archive to build Cargo Registry Web API length-framed protocol; no repackaging. Anonymous preflight and byte verification reject conflicts; bootstrap only missing crate, OIDC only after bootstrap. Same-run certified candidate and provider check, guarded canonical main workflow only. Separate public consumer build evidence before ledger records; no local heavy build.
- acceptance:
  - "Run `bun test tools/scripts/package/crates-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` with mocked network and exact private historical archive framing check."
  - "Run `bun run validate` and `git diff --check`. Workflow publication requires exact archive admission and explicit owner-authorized catalog."
- shipped-in: `271d7bedc42d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 271d7bedc42d, validate exit 0 and tests 117/117 claimed, no recorded run cited; acceptance 2/2: (1) 117/117 tests passed with Python 3.13 including mocked Cargo index, bootstrap and trusted publication. Replayed 0.17.1 private proof (435347 bytes) and hosted … (2) validate and diff check passed. Inspected workflow and registry admission tests for missing exchange IDs, ordinary and bootstrap credential mismatches, exact a… — Reviewed the shipped change and current CI workflow. Ran the Maven diagnostic, NuGet publication, record-nuget, crates publication and registry workflows suites. 117 passed, zero skipped. No public mutations.

## acceptance

- Run `bun test tools/scripts/package/crates-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` with mocked network and exact private historical archive framing check.
- Run `bun run validate` and `git diff --check`. Workflow publication requires exact archive admission and explicit owner-authorized catalog.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1030630,"agent":"gpt-6.2-sol","at":"2026-12-20T21:46:23.541Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-671e2fe8-all/guarded-crates-bootstrap","wallMs":1030630}
