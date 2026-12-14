---
id: x-89d2e086
title: "Certify the Docs shell and app handoff on the exact candidate SHA"
kind: fix
status: in-progress
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:26:45.545Z
---

# x-89d2e086 — Certify the Docs shell and app handoff on the exact candidate SHA

## goal

Require the hosted cumulative release certification to execute and retain the Docs shell suite and static build for the exact candidate SHA, including a real browser check of the explicit Docs-to-Preview state handoff.

## why

Docs runs a separate hosted workflow that tests and builds its site, but that workflow is not part of the cumulative yampdf-certification-v1 artifact required for release promotion. The current surface selector contains core, offlinePlatform, bindings, preview, and mcp, with no Docs surface, so a green release certificate can omit Docs. The completed shared-shell work also has separate Docs-side link and Preview-side restoration tests, but no browser test that follows one user action across both applications. Existing x-68fb581e explicitly excluded selected-surface certification changes; this follow-up addresses that gap without changing the release policy or publishing Pages.

## non-goals

- Deploy the Docs site or publish packages, releases, or benchmark data.
- Add a Docker image, new runtime matrix, or new browser engine; reuse the managed pinned browser and existing CI provisioning.
- Change optional benchmark, Pages publication, or unrelated SDK certification workflows.

## slices

- global_gate: none

### S1 — Prove the explicit Docs-to-Preview browser handoff
- **Status**: review
- **Files**: `new:apps/docs/tests/shell-handoff.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing built Docs and Preview browser harnesses and managed pinned engine. A real user click from a localized Docs route must open the explicitly configured local Preview and preserve locale, theme, operation, SDK language, and example selection. Assert that static Docs load and navigation make no loopback Preview request before the user chooses the handoff. Keep Docs and Preview build servers bounded and close them on all paths. This test is a single cross-app browser scenario; it does not replace the existing independent routing tests.
- acceptance:
  - "`bun test apps/docs/tests/shell-handoff.spec.ts --bail` proves a real browser click carries locale, theme, operation, SDK language, and example selection from a localized Docs page to Preview, and proves no local Preview request occurs before that click."
  - "`bun run validate` and `bun run typecheck` exit 0 with the new browser handoff test included in the repository checks."
- criterion-evidence: 1 pass apps/docs/tests/shell-handoff.spec.ts @0fa2dc7
- ledger: {"activeMs":107366,"agent":"gpt-6-luna","at":"2026-12-14T13:35:22.366Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-89d2e086-S1/certify-the-docs-shell-and-app-handoff-on-the","wallMs":107366}
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/docs/tests/shell-handoff.spec.ts @0fa2dc7

### S2 — Include Docs in exact-SHA cumulative CI certification
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/release.script.ts`, `.github/workflows/pr.yml`, `.github/workflows/docs.yml`, `new:.github/actions/build-docs/action.yml`
- **Gate**: e2e
- **Decisions**: Add Docs as a selected surface in the existing cumulative certification model. Route Docs and shared app-shell inputs to named Docs suite and static-build jobs that operate on the exact candidate checkout and use the repository's existing frozen dependencies and managed browser provisioning. Require those job results in the yampdf-certification-v1 artifact and exact-SHA promotion check. Reuse the Docs workflow's existing tests/build and avoid duplicate builds within a workflow. A failed, cancelled, or skipped required Docs job must leave the candidate uncovered. Keep browser provisioning and Rust/toolbox setup aligned with existing CI ownership; do not broaden optional benchmark or Pages publication jobs.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves Docs and app-shell path selection, exact candidate-SHA coverage, and that failed, cancelled, or skipped Docs suite/build jobs cannot produce covered certification."
  - "`bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass and verify that Docs suite/build job names, dependencies, and artifact results are wired into the cumulative CI workflow."
  - "`gh run view <run-id> --json conclusion,headSha,jobs` and the downloaded `yampdf-certification-v1-<attempt>` artifact prove a hosted PR run for a Docs or shared app-shell change retains successful Docs suite and static-build results for the exact `candidateSha`; a failed, skipped, missing, or mismatched Docs result leaves certification uncovered."

## acceptance

- `bun test apps/docs/tests/shell-handoff.spec.ts --bail` proves a real browser click carries locale, theme, operation, SDK language, and example selection from a localized Docs page to Preview, and proves no local Preview request occurs before that click.
- `bun run validate` and `bun run typecheck` exit 0 with the new browser handoff test included in the repository checks.
- `bun test tools/scripts/ci/certification.spec.ts --bail` proves Docs and app-shell path selection, exact candidate-SHA coverage, and that failed, cancelled, or skipped Docs suite/build jobs cannot produce covered certification.
- `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass and verify that Docs suite/build job names, dependencies, and artifact results are wired into the cumulative CI workflow.
- `gh run view <run-id> --json conclusion,headSha,jobs` and the downloaded `yampdf-certification-v1-<attempt>` artifact prove a hosted PR run for a Docs or shared app-shell change retains successful Docs suite and static-build results for the exact `candidateSha`; a failed, skipped, missing, or mismatched Docs result leaves certification uncovered.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T13:26:50.227Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-89d2e086-all-G2/work"}
