---
id: x-89d2e086
title: "Certify the Docs shell and app handoff on the exact candidate SHA"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:26:45.545Z
shipped-in:
  - "d1acbd28fbd7"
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
- **Status**: done
- **Files**: `new:apps/docs/tests/shell-handoff.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing built Docs and Preview browser harnesses and managed pinned engine. A real user click from a localized Docs route must open the explicitly configured local Preview and preserve locale, theme, operation, SDK language, and example selection. Assert that static Docs load and navigation make no loopback Preview request before the user chooses the handoff. Keep Docs and Preview build servers bounded and close them on all paths. This test is a single cross-app browser scenario; it does not replace the existing independent routing tests.
- acceptance:
  - "`bun test apps/docs/tests/shell-handoff.spec.ts --bail` proves a real browser click carries locale, theme, operation, SDK language, and example selection from a localized Docs page to Preview, and proves no local Preview request occurs before that click."
  - "`bun run validate` and `bun run typecheck` exit 0 with the new browser handoff test included in the repository checks."
- criterion-evidence: 1 pass apps/docs/tests/shell-handoff.spec.ts @0fa2dc7
- ledger: {"activeMs":107366,"agent":"gpt-6-luna","at":"2026-12-14T13:35:22.366Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-89d2e086-S1/certify-the-docs-shell-and-app-handoff-on-the","wallMs":107366}
- shipped-in: `d1acbd28fbd7`
- criterion-evidence: 1 pass apps/docs/tests/shell-handoff.spec.ts @0fa2dc7
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/docs/tests/shell-handoff.spec.ts @0fa2dc7
- criterion-evidence: 1 pass apps/docs/tests/shell-handoff.spec.ts @0fa2dc7
- review-log: approved by mai-code-2-flash — verified at d1acbd28fbd7, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact named command in G65 at shipped-in:1 pass /0 fail, exit0 (78.6s,5 expect() calls) — "an explicit Docs browser handoff opens Preview with the sele… (2) bun run typecheck exit0 AND bun run validate PASS exit0 in G65 at shipped-in d1acbd28fbd7; the new shell-handoff.spec.ts is inside apps/docs/tests which valida… — Gate e2e satisfied:1/1 browser test green (real Docs-to-Preview click handoff, no premature Preview request) plus zero-exit typecheck and validate. Candidate d1acbd28fbd7 verified ancestor of G65 HEAD. The handoff test runs the real browser through both locales and asserts the selected app state (locale, theme, operation, SDK language, example) survives into Preview.

### S2 — Include Docs in exact-SHA cumulative CI certification
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/package/preview-project-rehearsal.service.ts`, `tools/scripts/package/preview-project-rehearsal.spec.ts`, `tools/scripts/package/registry-candidate-provenance.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `.github/workflows/pr.yml`, `.github/workflows/docs.yml`, `new:.github/actions/build-docs/action.yml`
- **Gate**: e2e
- **Decisions**: Add Docs as a selected surface. Use one direct docs-suite job with the locked Docs tests (including S1), managed browser, offline verified outputs and static Pages build in a shared composite action. Standalone manual and published-snapshot refreshes call the same action. PR and push verification run the shared action exclusively in cumulative CI, avoiding duplicate builds. Require the exact candidate Docs result for promotion, with selective scheduling and receipt inheritance only for unchanged inputs. Permit the existing tagged rehearsal and registry candidate consumers to verify historical releases against the immutable candidate workflow after their existing promotion and tree checks. Keep deployment and registry publication out of scope.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves Docs and app-shell path selection, exact candidate-SHA coverage, and failure, cancellation, skip or missing evidence cannot certify selected Docs."
  - "`bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass and verify that the Docs job runs both browser tests and the static build once through one shared action and supplies its result to cumulative CI."
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail` rejects incomplete new candidate evidence and preserves historical tagged release verification using the exact candidate workflow, never the received artifact as the surface contract."
  - "`gh run view <run-id> --json conclusion,headSha,jobs` and its `yampdf-certification-v1-<attempt>` artifact prove an integrated hosted run certifies the exact candidate SHA after executing Docs browser tests, including the S1 handoff, offline verified outputs and the static Pages build. Failure, cancellation, skip, missing or mismatched Docs evidence leaves certification uncovered."
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @608ffcc
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @608ffcc
- ledger: {"activeMs":329901,"agent":"gpt-6-luna","at":"2026-12-14T13:43:18.901Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-89d2e086-S2/docs-exact-certification","wallMs":329901}
- shipped-in: `f681c644a63f`
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @608ffcc
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @608ffcc
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-bb7d8495
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @608ffcc
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @608ffcc
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @608ffcc
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @608ffcc
- review-log: requested_changes by mai-code-2-flash — Gate e2e: C1-C3 verified green in G65 (exact commands run at shipped-in f681c644a63f). C4 needs one green integrated pr.yml run at a head containing the candidate — re-verify once the Java WorkerTransportService API and the workbench alignment assertion are reconciled by their owning tracks; the certification machinery itself behaved correctly (refused on failure), so only the positive hosted-run proof is missing.; unmet: `gh run view <run-id> --json conclusion,headSha,jobs` and its `yampdf-certification-v1-<attempt>` artifact prove an integrated hosted run certifies the exact candidate SHA after executing Docs browser tests, including the S1 handoff, offline verified outputs and the static Pages build. Failure, cancellation, skip, missing or mismatched Docs evidence leaves certification uncovered. => Dispatched and watched the integrated run at the candidate: run49305763485 (headSha ec4e11290fa, S2 candidate f681c644a63f verified ancestor of that head) completed with conclusion FAILURE, so no yampdf-certification-v1 artifact certifies the SHA — the positive half of the criterion (an integrated run certifying after green Docs browser tests + offline outputs + static Pages build) is therefore uncovered. The negative half IS demonstrated by the slice machinery (see note): the certification script (certification.script.ts:434-437) correctly refused to certify on the failed evidence. Two blocking failures, both OUTSIDE this slice declared Files (named per the file-scope rule, not counted as slice defects): (1) preview-suite `alignedWorkbenchHeaders` assertion — viewerBarDelta 2.503814697265625 Expected true (the workbench/viewport alignment family already tracked by x-f683995c/x-70075f7c); (2) bindings-tier1 `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java:62 error: cannot find symbol projectWorkerEnvironment` — the same Java-binding API mismatch that failed native-consumer run49298548595 today (x-94958ea1 track). C1 (certification.spec65 pass /0 fail), C2 (workflows audit PASS incl. the Docs-shared-action lines + validate PASS) and C3 (release_gates + preview-project-rehearsal + registry-candidate55 pass /1 skip /0 fail) are green and stand

## acceptance

- `bun test apps/docs/tests/shell-handoff.spec.ts --bail` proves a real browser click carries locale, theme, operation, SDK language, and example selection from a localized Docs page to Preview, and proves no local Preview request occurs before that click.
- `bun run validate` and `bun run typecheck` exit 0 with the new browser handoff test included in the repository checks.
- `bun test tools/scripts/ci/certification.spec.ts --bail` proves Docs and app-shell path selection, exact candidate-SHA coverage, and failure, cancellation, skip or missing evidence cannot certify selected Docs.
- `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass and verify that the Docs job runs both browser tests and the static build once through one shared action and supplies its result to cumulative CI.
- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail` rejects incomplete new candidate evidence and preserves historical tagged release verification using the exact candidate workflow, never the received artifact as the surface contract.
- `gh run view <run-id> --json conclusion,headSha,jobs` and its `yampdf-certification-v1-<attempt>` artifact prove an integrated hosted run certifies the exact candidate SHA after executing Docs browser tests, including the S1 handoff, offline verified outputs and the static Pages build. Failure, cancellation, skip, missing or mismatched Docs evidence leaves certification uncovered.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T13:26:50.227Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-89d2e086-all-G2/work"}
