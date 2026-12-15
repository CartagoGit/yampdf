---
id: x-fe226c4d
title: "x-635ef3ef S3 follow-up: Certify shared build helpers and their executable validations"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
follows: x-635ef3ef S3
shipped-in:
  - "27046cb210cd"
---

# x-fe226c4d — x-635ef3ef S3 follow-up: Certify shared build helpers and their executable validations

## goal

Deliver x-635ef3ef S3, which was added while x-635ef3ef was in review:

- `bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance.: S3 was added while x-635ef3ef was in review
- `bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification.: S3 was added while x-635ef3ef was in review
- `bun run validate` confirms the release source rules and workflow stay consistent.: S3 was added while x-635ef3ef was in review

## why

A proposal in review never returns to work: x-635ef3ef S3 is delegated here (follow-up), so the rest of x-635ef3ef is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-635ef3ef: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify shared build helpers and their executable validations
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance. — proven by tools/scripts/ci/certification.spec.ts"
  - "`bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification. — proven by tools/scripts/ci/certification.spec.ts"
  - "`bun run validate` confirms the release source rules and workflow stay consistent. — proven by tools/scripts/ci/certification.spec.ts"
- shipped-in: `27046cb210cd`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 27046cb210cd, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in this review unit: 56 pass, 0 fail, 252 expect() calls, exit 0 (870ms) — the certification surface-selection rows (Java toolchain hel… (2) Ran exactly as declared: 'CI WORKFLOWS AUDIT PASS', exit 0 — the audit enforces the selected required suites in the tiered workflows (3) bun run validate PASS, exit 0 in this review unit — Independent reviewer (implementer gpt-6.2-sol; delegated x-635ef3ef S3 follow-up). All three declared gates pass on the delivered state: the CI test suite proves surface selection with retained baselines for the Java packaging helper and shared capabilities specs, the workflows audit refuses skipped required suites, and validate confirms release-source/workflow consistency. Non-goals hold: x-635ef3ef stays closed, only certification/workflow files touched.

## acceptance

- `bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance.
- `bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification.
- `bun run validate` confirms the release source rules and workflow stay consistent.
