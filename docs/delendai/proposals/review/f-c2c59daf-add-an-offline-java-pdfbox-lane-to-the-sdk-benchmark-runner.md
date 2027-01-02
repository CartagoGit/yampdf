---
id: f-c2c59daf
title: "Add an offline Java PDFBox lane to the SDK benchmark runner"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:33:35.103Z
---

# f-c2c59daf — Add an offline Java PDFBox lane to the SDK benchmark runner

## goal

Add Java as a fourth reproducible, measured SDK comparison lane using the released YamPdf Java artifact and Apache PDFBox. The lane must share the existing merge-10-ordered-memory inputs, seed pairs, constrained toolbox environment, correctness oracles, artifact format, and last-good retention behavior so its results can be compared with the current JavaScript, Python, and PHP lanes.

## why

The existing cross-SDK benchmark proposal explicitly deferred Java/PDFBox until after the first three lanes. The runner, artifact contract, Studio, and workflow still admit only JavaScript, Python, and PHP, so the public Java SDK cannot yet be compared in the measured pipeline. A fourth lane closes that planned gap while preserving exact release provenance and independently verified output.

## non-goals

- Do not change, publish, or release any YamPdf SDK or package.
- Do not add Go, .NET, Rust, Ruby, CLI tools, or more than one new benchmark lane in this proposal.
- Do not add performance claims or expose the benchmark artifact in Docs/Pages; retain the existing evidence-only workflow.
- Do not fetch dependencies during timed samples or admit unreceipted Java SDK builds.

## slices

- global_gate: type

### S1 — Add the pinned Java/PDFBox lane across runner, evidence, and workflow
- **Status**: review
- **Files**: `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `new:tools/scripts/benchmark/java-pdfbox-lane.script.ts`, `new:tools/scripts/benchmark/java-participant-helper.script.java`, `new:tools/scripts/benchmark/java-pdfbox-dependencies.lock.json`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts`, `new:tools/scripts/benchmark-artifacts/tests/java-publication-source.spec.ts`, `tools/scripts/benchmark-artifacts/verify.script.ts`, `tools/scripts/benchmark-artifacts/README.md`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts`, `libs/benchmark-contract/artifacts/refresh.service.ts`, `libs/benchmark-contract/artifacts/verify.service.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `.github/workflows/benchmarks.yml`
- **Gate**: type
- **Decisions**: Use the currently released public YamPdf Java SDK only when exact Maven coordinates, artifact SHA-256, POM, and public consumer receipt match releases/state.json. Compare with Apache PDFBox 3.0.8 via PDFMergerUtility; 3.0.8 is required because PDFBox 3.0.6 output fails qpdf with the known /Size writer defect. Record full PDFBox dependency closure, Apache-2.0 license and META-INF/NOTICE evidence, and SHA-256 values in the committed lock. Resolve the matching worker release by the exact worker and manifest hashes in the public Java consumer proof. Stage and verify artifacts before timing; compile the small Java adapter outside timed intervals; run each sample in a fresh constrained network-disabled toolbox container and include cold JVM startup measured by the host monotonic clock. Use equal in-memory input/output boundaries, existing deterministic fixtures, three seeded pairs, qpdf oracle, evidence schema, prior-artifact preservation, and combined workflow artifact. Admit four languages end-to-end, add Java refresh triggers for runner inputs, and display Java as a separate lane in Studio. Keep runner/helper and lock inputs in the fingerprint. No choices remain open.
- acceptance:
  - "`bun test tools/scripts/benchmark/tests/runner.spec.ts tools/scripts/benchmark-artifacts/tests/refresh.spec.ts tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts` passes with Java covered for input validation, exact release admission, seeded sample pairing, adapter execution, fingerprint changes, and preserving the prior verified snapshot on lane failure."
  - "`bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=java --output=.cache/yampdf/benchmark-java` and `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=.cache/yampdf/benchmark-java` produce a valid Java receipt with the existing merge-10-ordered-memory workload and independent qpdf correctness evidence; measured containers have no network access and include fresh JVM startup per sample."
  - "`bun run validate` passes with the fourth lane admitted by artifact validation and displayed in Benchmarks Studio; the scheduled/manual workflow combines Java with the existing verified JavaScript, Python, and PHP records in `benchmark-evidence`, and retains the prior good artifact when Java refresh fails."
- shipped-in: `f8f7749532ed`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/benchmark/tests/runner.spec.ts tools/scripts/benchmark-artifacts/tests/refresh.spec.ts tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts` passes with Java covered for input validation, exact release admission, seeded sample pairing, adapter execution, fingerprint changes, and preserving the prior verified snapshot on lane failure.
- `bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=java --output=.cache/yampdf/benchmark-java` and `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=.cache/yampdf/benchmark-java` produce a valid Java receipt with the existing merge-10-ordered-memory workload and independent qpdf correctness evidence; measured containers have no network access and include fresh JVM startup per sample.
- `bun run validate` passes with the fourth lane admitted by artifact validation and displayed in Benchmarks Studio; the scheduled/manual workflow combines Java with the existing verified JavaScript, Python, and PHP records in `benchmark-evidence`, and retains the prior good artifact when Java refresh fails.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1744775,"agent":"gpt-6-luna","at":"2026-12-30T22:33:41.734Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/f-c2c59daf-all-G2/java-pdfbox-benchmark","wallMs":7052775}
