---
id: x-07d90906
title: "Diagnose failed certified Maven Central deployments without registry mutation"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T01:37:39.211Z
shipped-in:
  - "2510f48443aa813add0a92ff8e1c6232044a3a43"
---

# x-07d90906 — Diagnose failed certified Maven Central deployments without registry mutation

## goal

Obtain the bounded Central Portal status and safe validation diagnostics for an exact previously failed Maven deployment from the certified main publisher workflow.

## why

Java 0.3.3 run 50707224925-1 successfully qualified its exact archives and received deployment a5237118-c07b-46fd-942e-d88c7b1587c0, which Central marked FAILED. Its public POM remains absent and the publisher intentionally refuses ambiguous retries. The provider reports a validation errors field, but the current workflow records only the terminal state.

## non-goals

- No upload, deletion, reset, signing, registry mutation, deployment recovery override or package version change.
- No raw provider response, credential exposure or secret access outside the protected authenticated status-only step.

## slices

- global_gate: none

### S1 — Authenticate and diagnose exact failed Maven deployment with immutable journal evidence
- **Status**: done
- **Files**: `.github/workflows/publish-maven.yml`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/release/engine/registry-workflow-artifact.service.ts`, `new:tools/scripts/package/maven-diagnostic.script.ts`, `new:tools/scripts/package/maven-diagnostic.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Add mutually exclusive diagnose dispatch to the existing protected main publisher workflow; publish/candidate/qualification/public proof jobs only run in publish mode. Admit prior completed failed original publisher run and attempt, authentic journal and candidate proof/receipt artifacts, exact release tag/source/promotion/current certified workflow, matching deployment id and journal identity. Before credentials, verify all source evidence; again before authenticated status POST. Only call Central /api/v1/publisher/status with the admitted id query parameter, with exact Maven token-derived authorization, no private key. Bound response size and sanitize validated errors against known credential values and unsafe content; generic errors for malformed or mismatched provider response. Keep failed journal unchanged and archive diagnostic receipt separately. Official provider status documentation: https://central.sonatype.org/publish/publish-portal-api/.
- acceptance:
  - "Run `bun test tools/scripts/package/maven-diagnostic.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`; authenticate only after exact failed workflow, journal, deployment and promotion admission; reject alternate head, wrong deployment, malformed status, oversized response and credential reflection; assert exactly one status request with no registry mutations."
  - "Run `bun run typecheck` and `bun run validate`; read-only mode must never stage candidate or invoke signing/upload and cannot expose credentials or unsafe raw provider response."
- ledger: {"activeMs":97241,"agent":"gpt-6.2-sol","at":"2026-12-21T01:45:11.241Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-07d90906-S1/maven-status-diagnosis","wallMs":97241}
- shipped-in: `2510f48443aa`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/package/maven-diagnostic.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts @6e94605
- review-log: approved by gpt-6.3-astra — verified at 2510f48443aa, validate exit 0 and tests 117/117 claimed, no recorded run cited; acceptance 2/2: (1) 117 tests passed with Python 3.13 including Maven deployment mismatch, journal and archive admission, malformed and 65537-byte provider responses and credentia… (2) Read-only status test makes exactly one mocked request and asserts zero registry writes. Checked the diagnostic and workflow paths. Typecheck and validate pass… — Reviewed the shipped change and current CI workflow. Ran the Maven diagnostic, NuGet publication, record-nuget, crates publication and registry workflows suites. 117 passed, zero skipped. No public mutations.

## acceptance

- Run `bun test tools/scripts/package/maven-diagnostic.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`; authenticate only after exact failed workflow, journal, deployment and promotion admission; reject alternate head, wrong deployment, malformed status, oversized response and credential reflection; assert exactly one status request with no registry mutations.
- Run `bun run typecheck` and `bun run validate`; read-only mode must never stage candidate or invoke signing/upload and cannot expose credentials or unsafe raw provider response.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-21T01:37:44.451Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-07d90906-all/work"}
