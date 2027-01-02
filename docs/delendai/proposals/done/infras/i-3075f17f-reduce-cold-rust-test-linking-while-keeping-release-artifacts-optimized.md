---
id: i-3075f17f
title: "Reduce cold Rust test linking while keeping release artifacts optimized"
kind: infra
status: done
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:40:33.408Z
shipped-in:
  - "a36fcfdf6607"
---

# i-3075f17f — Reduce cold Rust test linking while keeping release artifacts optimized

## goal

Reduce the duration of hosted Rust test compilation while preserving the complete test scope and verification of release-profile workers.

## why

Exact develop 8e85645c hosted Rust core test step took 17 min 47 sec and finished with 387 passed and 5 ignored, before fixture and PDF-parity checks. At exact d209cb341 on the same local toolchain with two Cargo jobs, cold optimized no-run builds emitted the same 56 executable targets in 128 sec with LTO off and 1981 sec with thin LTO. Late local concurrent workload means the comparison is exploratory and not a hosted speedup claim. Both completed 387 passed, zero failed and five ignored across 58 suite result rows. The comparison used the same pinned fixture inputs and neither arm changed the published worker profile.

## non-goals

- Changing the optimized release profile for shipped library or worker packages.
- Dropping test targets, reducing runtime assertions or accepting incomplete certification.
- Claiming runtime or hosted performance from an isolated compile-only observation.

## slices

- global_gate: none

### S1 — Qualify an optimized test-only Cargo profile against current certification
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.toml`, `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `docs/quality.md`
- **Gate**: type
- **Decisions**: Keep one release profile for distribution. A separately named CI test profile inherits release optimization while disabling LTO. Compare complete test executable inventories, test result counts, and any ignored targets, and measure repeated warm and cold hosted-equivalent timings. Ensure the actual release-profile worker still passes required fixtures and installed SDK smoke before any certification change. If an assertion or coverage differs, leave current selection unchanged.
- acceptance:
  - "`cargo test --locked --profile ci-test --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1` covers the same executable targets, test totals and fixtures as the current release test invocation."
  - "`bun run validate` enforces separate test and release paths. Exact hosted candidate certification retains all six surfaces and a release-profile worker pass for package and PDF fixtures."
- shipped-in: `a36fcfdf6607`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at a36fcfdf6607, validate exit 0 and tests 388/388 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact command in the fresh unit with CARGO_BUILD_JOBS=2 after provisioning image corpus: exit0,388 passed,0 failed,5 ignored across56 Running suite row… (2) bun run validate PASS exit0 in the fresh unit. Hosted run49400065124 (head8f64fdaef2676f748401de44a551d58b472c6433) concluded success and contains candidate a3… — Candidate a36fcfdf6607 verified ancestor of unit HEAD. ci-test exact rerun388/388 passing execution counts,0 failed,5 ignored,56 suite rows. validate PASS. Hosted PR49400065124 success with all six surface families and release-profile PDF/fixture/parity steps.

## acceptance

- `cargo test --locked --profile ci-test --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1` covers the same executable targets, test totals and fixtures as the current release test invocation.
- `bun run validate` enforces separate test and release paths. Exact hosted candidate certification retains all six surfaces and a release-profile worker pass for package and PDF fixtures.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":684280,"agent":"gpt-6-luna","at":"2026-12-14T15:40:37.494Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/i-3075f17f-all-G2/optimized-core-test-profile","wallMs":2510280}
