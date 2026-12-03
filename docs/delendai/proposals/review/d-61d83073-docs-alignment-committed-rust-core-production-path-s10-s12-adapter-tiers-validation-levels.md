---
id: d-61d83073
title: "Docs alignment: committed Rust-core production path (S10-S12), adapter tiers, validation levels"
kind: docs
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T13:00:26.047Z
last-transition-id: 1256dcae-2283-4e45-959a-49106148a6a8
last-correlation-id: 1256dcae-2283-4e45-959a-49106148a6a8
last-transition-from: in-progress
last-transition-at: 2026-12-03T13:04:07.212Z
shipped-in:
  - "4b1aefe2fc9a"
---

# d-61d83073 — Docs alignment: committed Rust-core production path (S10-S12), adapter tiers, validation levels

## goal

Make the planning documents state completely what the owner actually decided: one Rust core + C ABI compiled once per platform, thin per-language adapters, tiered support (Tier 1 TS/JS/PHP/Python/Rust), four-level validation CI without Cartesian explosion; and mark the current TS core honestly as provisional with the Rust path now scheduled, not optional.

## why

Owner reviewed the original analysis conversation and found the repo docs under-represent the committed plan: Rust core reads as a mere candidate (status P) and the roadmap stops at S9 with no Rust sprint, so agents kept extending the provisional TS layer instead of building the agreed production core.

## non-goals

- No code changes in this proposal
- No registry publication
- No new language commitments beyond the documented tiers

## slices

- global_gate: none

### S1 — Roadmap S10-S12: Rust core + C ABI production path, adapter tiers, validation levels
- **Status**: done
- **Files**: `docs/planning/ROADMAP.md`, `docs/planning/04-integrations.md`, `docs/planning/06-quality-ci.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with ROADMAP.md carrying S10 (Rust core vertical slice + C ABI measured vs worker), S11 (bindings consume native core), S12 (tiered CI + publication readiness) rows with verifiable exit gates, 04-integrations.md stating Tier 1/2/3 support commitment, and 06-quality-ci.md stating the four validation levels (PR/merge/nightly/release) and changed-surface matrix selection"
- shipped-in: `4b1aefe2fc9a`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 4b1aefe2fc9a, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree: bun run validate exit 0 PASS (22 ok checks); ROADMAP.md lines 17-19 carry S10/S11/S12 rows with concrete exit gates (real PDF vi… — docs-only, independently verified: git show --stat e2f6f04 touches only 6 .md files, no code

### S2 — Honest current-state docs: provisional TS core vs planned Rust core
- **Status**: done
- **Files**: `core/README.md`, `README.md`, `docs/adr/ADR-S0-001-engine-and-transport.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with core/README.md and README.md stating plainly that the executable core today is provisional TypeScript and the Rust core + C ABI is the committed production architecture now tracked as roadmap S10-S12 (not an abandoned proposal), and ADR-S0-001 carrying a dated addendum recording that decision"
- shipped-in: `4b1aefe2fc9a`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 4b1aefe2fc9a, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: bun run validate exit 0 PASS; core/README.md title says PROVISIONAL TypeScript and lines 7-16 state the final architecture is committed not optiona… — docs-only, independently verified; honest provisional status present in both READMEs; dated ADR addendum present; no code changed in e2f6f04

## acceptance

- `bun run validate` exits 0 with ROADMAP.md carrying S10 (Rust core vertical slice + C ABI measured vs worker), S11 (bindings consume native core), S12 (tiered CI + publication readiness) rows with verifiable exit gates, 04-integrations.md stating Tier 1/2/3 support commitment, and 06-quality-ci.md stating the four validation levels (PR/merge/nightly/release) and changed-surface matrix selection
- `bun run validate` exits 0 with core/README.md and README.md stating plainly that the executable core today is provisional TypeScript and the Rust core + C ABI is the committed production architecture now tracked as roadmap S10-S12 (not an abandoned proposal), and ADR-S0-001 carrying a dated addendum recording that decision
