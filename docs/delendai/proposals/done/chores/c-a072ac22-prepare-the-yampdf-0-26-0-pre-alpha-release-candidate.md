---
id: c-a072ac22
title: "Prepare the YamPdf 0.26.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T18:22:45.087Z
shipped-in:
  - "b75cdf2c03f4"
---

# c-a072ac22 — Prepare the YamPdf 0.26.0 pre-alpha release candidate

## goal

Prepare reproducible changelogs and exact component metadata for a validated pre-alpha promotion.

## why

Benchmark Studio and package download pages now expose verified comparison and download data. The Release Engine plan classifies the product candidate as 0.26.0 and each of the two changed apps as a patch.

## non-goals

- Changing public registry state for unchanged SDKs.
- Changing the pre-alpha lifecycle stage.

## slices

- global_gate: none

### S1 — Prepare exact product and application changelogs
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `package.json`, `releases/state.json`, `releases/compatibility.json`
- **Gate**: type
- **Decisions**: Use the Release Engine against the integrated base and preserve all official publication receipts. Recheck exact promotion certification after any new change. The public Git release must link the component tags and their generated notes.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` produces byte-identical tracked changes when repeated and preserves the official registry receipt history."
  - "`bun run validate` and `bun run typecheck` pass against the prepared tree."
  - "`bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata, exact candidate gates, and registry policy."
- shipped-in: `b75cdf2c03f4`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b75cdf2c03f4, validate exit 0 and tests 177/177 claimed, no recorded run cited; acceptance 3/3: (1) Ran the exact prepare command twice in the fresh unit: both exit0; status hash was identical after first and second runs (7858a171b2ead8d762db12baf834693f), st… (2) After the repeated prepare run, bun run validate PASS exit0 and bun run typecheck exit0 in the fresh unit at candidate b75cdf2c03f4. (3) Ran the exact suite:177 pass,0 fail,1068 expect() calls across12 files, exit0 in82.58s. — Candidate b75cdf2c03f4 verified ancestor of the fresh unit HEAD. Gate type: prepare idempotency proven twice, validate PASS, typecheck0, release-engine177/177.

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --json` produces byte-identical tracked changes when repeated and preserves the official registry receipt history.
- `bun run validate` and `bun run typecheck` pass against the prepared tree.
- `bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata, exact candidate gates, and registry policy.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":445650,"agent":"gpt-6-luna","at":"2026-12-14T18:22:49.654Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-a072ac22-all-G2/prepare-0-26-0-prealpha","wallMs":445650}
