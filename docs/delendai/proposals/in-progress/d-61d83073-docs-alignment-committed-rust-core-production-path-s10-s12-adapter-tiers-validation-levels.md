---
id: d-61d83073
title: "Docs alignment: committed Rust-core production path (S10-S12), adapter tiers, validation levels"
kind: docs
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T13:00:26.047Z
last-transition-id: d846f6b2-0d95-4390-bb44-8b6f4872a2b4
last-correlation-id: d846f6b2-0d95-4390-bb44-8b6f4872a2b4
last-transition-from: ready
last-transition-at: 2026-12-03T13:03:59.240Z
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
- **Status**: pending
- **Files**: `docs/planning/ROADMAP.md`, `docs/planning/04-integrations.md`, `docs/planning/06-quality-ci.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with ROADMAP.md carrying S10 (Rust core vertical slice + C ABI measured vs worker), S11 (bindings consume native core), S12 (tiered CI + publication readiness) rows with verifiable exit gates, 04-integrations.md stating Tier 1/2/3 support commitment, and 06-quality-ci.md stating the four validation levels (PR/merge/nightly/release) and changed-surface matrix selection"

### S2 — Honest current-state docs: provisional TS core vs planned Rust core
- **Status**: pending
- **Files**: `core/README.md`, `README.md`, `docs/adr/ADR-S0-001-engine-and-transport.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with core/README.md and README.md stating plainly that the executable core today is provisional TypeScript and the Rust core + C ABI is the committed production architecture now tracked as roadmap S10-S12 (not an abandoned proposal), and ADR-S0-001 carrying a dated addendum recording that decision"

## acceptance

- `bun run validate` exits 0 with ROADMAP.md carrying S10 (Rust core vertical slice + C ABI measured vs worker), S11 (bindings consume native core), S12 (tiered CI + publication readiness) rows with verifiable exit gates, 04-integrations.md stating Tier 1/2/3 support commitment, and 06-quality-ci.md stating the four validation levels (PR/merge/nightly/release) and changed-surface matrix selection
- `bun run validate` exits 0 with core/README.md and README.md stating plainly that the executable core today is provisional TypeScript and the Rust core + C ABI is the committed production architecture now tracked as roadmap S10-S12 (not an abandoned proposal), and ADR-S0-001 carrying a dated addendum recording that decision
