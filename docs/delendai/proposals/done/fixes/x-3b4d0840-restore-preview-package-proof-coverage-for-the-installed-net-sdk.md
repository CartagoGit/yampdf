---
id: x-3b4d0840
title: "Restore Preview package proof coverage for the installed .NET SDK"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T21:48:32.554Z
shipped-in:
  - "97035b7dc3f0"
---

# x-3b4d0840 — Restore Preview package proof coverage for the installed .NET SDK

## goal

Restore the complete Preview package preparer suite after adding .NET. Rehearse the same proof checks on a real local package test report while keeping hosted receipt authority with GitHub Actions.

## why

On develop 0235b2786c679209f3ffb10aa915925fbc54f461, the installed .NET feature has a locally exercised render, but bun test tools/scripts/package/preview-sdk-proof.spec.ts --bail now fails with Invalid or missing dotnet receipt before the first positive assertion. The package preparer's synthetic fixture only provides TypeScript, Python and PHP. The real local package suite produced JUnit and worker/browser evidence separately, but its output did not go through the full recorder. The withdrawn G139 approval conflated the execution receipt with the JUnit recorder output. This follow-up repairs the reproduced delivery and makes both proof contexts observable.

## non-goals

- Changing installed SDK render eligibility, adding packages or publishing a registry candidate.
- Issuing a hosted proof receipt for a local run, fabricating a workflow identity, bypassing tag or release validation, or deploying Preview.

## slices

- global_gate: none

### S1 — Cover both package sets and verify actual local .NET evidence
- **Status**: done
- **Files**: `tools/scripts/package/preview-sdk-proof.service.ts`, `tools/scripts/package/preview-sdk-proof.spec.ts`, `tools/scripts/package/preview-sdk-proof.script.ts`, `tools/scripts/package/preview-sdk-proof-gate.service.ts`, `tools/scripts/package/preview-sdk-proof-receipt.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the package preparer service seams to test staging identities deterministically. Keep the candidate revision authoritative for its SDK set. Show the previous three-SDK release path and the current four-SDK path, including .NET archive identity, launcher and runtime provenance, and explicit refusal before publishing proof when the candidate requires missing or invalid .NET evidence.
Share one JUnit and exact execution verification path for hosted and local results. An explicitly local recorder can verify and save a report from measured packages and a prepared descriptor. Its output records the verified SDK source release and the tested Preview source and excludes GitHub workflow identity and expiry required by the hosted receipt gate. Default hosted behavior keeps its existing authority and does not accept a local report for certification.
- acceptance:
  - "Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-sdk-proof-gate.spec.ts tools/scripts/package/preview-sdk-proof-receipt.spec.ts --bail` plus `bun run typecheck` and `bun run validate`. The current four-SDK preparer and historical three-SDK path pass, and required malformed or missing receipt cases fail before a publishable result is written."
  - "Scenario actual local .NET evidence: run the worker, HTTP and browser package suites with real SDKs and the official target worker. Run `bun tools/scripts/package/preview-sdk-proof.script.ts --output <proof-directory> --record-junit <real-junit-report> --local-evidence` on their measured JUnit and rehearsal descriptor. Preserve a matching local report with the package archive identities and tested Preview commit. Missing, skipped or altered .NET evidence is refused, and hosted evidence validation refuses the local report."
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @07c39f2
- ledger: {"activeMs":530979,"agent":"gpt-6.2-sol","at":"2026-12-15T22:00:58.979Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3b4d0840-S1/restore-preview-package-proof-coverage-for-the","wallMs":530979}
- shipped-in: `97035b7dc3f0`
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @07c39f2
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @07c39f2
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @07c39f2
- review-log: approved by gpt-5.6-luna — verified at 97035b7dc3f0, validate exit 0 and tests 22/22 claimed, no recorded run cited; acceptance 2/2: (1) Exact three proof suites passed 22/22 with 116 expectations; typecheck and validate also passed. Four-SDK and historical three-SDK paths plus malformed/missing… (2) Reviewed retained real local evidence JSON: tested commit and worker/archive digests include .NET; joined tool evidence records 41/0 with Maven external skip; … — Independent Luna review against exact merge 02e8c4636. Local .NET evidence was inspected with real archive/worker hashes; Alpine/hosted attribution remains separated from local evidence. No claim that local evidence certifies hosted release.

## acceptance

- Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-sdk-proof-gate.spec.ts tools/scripts/package/preview-sdk-proof-receipt.spec.ts --bail` plus `bun run typecheck` and `bun run validate`. The current four-SDK preparer and historical three-SDK path pass, and required malformed or missing receipt cases fail before a publishable result is written.
- Scenario actual local .NET evidence: run the worker, HTTP and browser package suites with real SDKs and the official target worker. Run `bun tools/scripts/package/preview-sdk-proof.script.ts --output <proof-directory> --record-junit <real-junit-report> --local-evidence` on their measured JUnit and rehearsal descriptor. Preserve a matching local report with the package archive identities and tested Preview commit. Missing, skipped or altered .NET evidence is refused, and hosted evidence validation refuses the local report.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T21:48:40.070Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3b4d0840-all/work"}
