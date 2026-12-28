---
id: v-c0dcf9fb
title: "Reuse Core and Preview certification for isolated PHP runtime matrix changes"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T07:47:59.370Z
---

# v-c0dcf9fb — Reuse Core and Preview certification for isolated PHP runtime matrix changes

## goal

Keep the exact-SHA certification chain for release while avoiding unrelated native and Preview suites for changes confined to the standalone PHP runtime qualification workflow and its helper tests.

## why

The PHP runtime cleanup implementation (5a03c19bd9fa9a3178ee316a532c276794da40ee) launched core-suite, preview-suite, and bindings-tier1 through broad tools/workflows patterns (run 52248999580). The three changed workflow and tooling files are only used by the standalone PHP runtime matrix. The real 14-lane qualification ran independently (52248642883).

## non-goals

- Changing runtime support, the PHP qualification matrix, publication rules, or cumulative evidence checks.
- Excluding shared tooling, Composer inputs or other workflow files.

## slices

- global_gate: none

### S1 — Keep bindings and the PHP check while reusing unaffected surfaces
- **Status**: review
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Exclude exactly the standalone matrix workflow and its two dedicated tool files from Core and Preview selection using the existing path exclusion mechanism. Bindings still selects its gate and the always-run gate executes the standalone helper tests unconditionally. Mixed changes invalidate affected surfaces as before, and missing evidence remains fail-closed.
- acceptance:
  - "Run `bun test tools/scripts/ci/` and verify a PHP-matrix-only candidate selects bindings, reuses exact Core and Preview evidence, and fails certification if the binding job is skipped; a mixed change still selects affected native suites."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/package/php-runtime-matrix.spec.ts`, and `bun run validate`; the workflow audit verifies the PHP helper test is unconditional in gate."
- shipped-in: `c9e0c999ce03`
- ledger: {"activeMs":64659,"agent":"gpt-6.2-sol","at":"2026-12-28T07:51:43.659Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-c0dcf9fb-S1/reuse-core-and-preview-certification-for","wallMs":64659}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 2 pass tools/scripts/package/php-runtime-matrix.spec.ts @a092af6

## acceptance

- Run `bun test tools/scripts/ci/` and verify a PHP-matrix-only candidate selects bindings, reuses exact Core and Preview evidence, and fails certification if the binding job is skipped; a mixed change still selects affected native suites.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/package/php-runtime-matrix.spec.ts`, and `bun run validate`; the workflow audit verifies the PHP helper test is unconditional in gate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T07:48:07.775Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-c0dcf9fb-all/work"}
