---
id: x-fe226c4d
title: "x-635ef3ef S3 follow-up: Certify shared build helpers and their executable validations"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
follows: x-635ef3ef S3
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
- **Status**: review
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance. — proven by tools/scripts/ci/certification.spec.ts"
  - "`bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification. — proven by tools/scripts/ci/certification.spec.ts"
  - "`bun run validate` confirms the release source rules and workflow stay consistent. — proven by tools/scripts/ci/certification.spec.ts"
- shipped-in: `27046cb210cd`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun test tools/scripts/ci/ --bail` proves that editing the Java packaging toolchain helper or its spec selects its actual functional suites with a retained baseline. Shared capabilities specs select and execute their actual validation path, while documentation keeps its existing inheritance.
- `bun tools/scripts/ci/workflows.script.ts` proves that those selected required suites cannot be skipped when advancing certification.
- `bun run validate` confirms the release source rules and workflow stay consistent.
