---
id: x-1bc6ba7e
title: "Carry the repository cache runtime into isolated release and engine fixtures"
kind: fix
status: review
type: proposal
track: quality
date: 2027-01-02
delendai-version: 0.6.5
createdAt: 2027-01-02T05:12:14.913Z
---

# x-1bc6ba7e — Carry the repository cache runtime into isolated release and engine fixtures

## goal

Keep the three isolated CLI test repositories self-contained when the cache runtime delegates Linux process inspection.

## why

GitHub Actions 53250940964 failed four release tests after the service began importing process-inspection.helper.ts. Two other fixture builders copied the same incomplete files.

## non-goals

- Leave the cache policy, production runtime and versioning rules unchanged.

## slices

- global_gate: none

### S1 — Share one cache runtime file list between isolated test repositories
- **Status**: review
- **Files**: `new:tools/scripts/cache/repository-cache-fixture.helper.ts`, `tools/scripts/release/engine/tests/fixture.helper.ts`, `tools/scripts/engine/fetch-engine.spec.ts`, `tools/scripts/rust/native.helper.spec.ts`
- **Gate**: type
- **Decisions**: Share the explicit test-only cache module list. Keep the fixture source boundary narrow and exercise actual commands in their isolated directories.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts` to reproduce and resolve the four import failures."
  - "Run `bun test tools/scripts/engine/fetch-engine.spec.ts tools/scripts/rust/native.helper.spec.ts` for both other consumers. Check typecheck, validate and git diff --check."
- shipped-in: `ff4a4ce8ce08`

## acceptance

- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts` to reproduce and resolve the four import failures.
- Run `bun test tools/scripts/engine/fetch-engine.spec.ts tools/scripts/rust/native.helper.spec.ts` for both other consumers. Check typecheck, validate and git diff --check.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2027-01-02T05:12:19.369Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-1bc6ba7e-all/cache-fixture"}
