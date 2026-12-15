---
id: c-f5f8c7f8
title: "Refresh the 0.32.0 release candidate after the shared Docs theme fix"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T19:31:51.072Z
---

# c-f5f8c7f8 — Refresh the 0.32.0 release candidate after the shared Docs theme fix

## goal

Keep the prepared pre-alpha component versions and changelogs derived from the exact integration source that includes the user-visible theme fix.

## why

The original 0.32.0 draft was prepared before the hosted Docs navigation failure was fixed. The fix touches production inputs shared by Preview, Benchmarks and Downloads. Recompute the prepared candidate mechanically before certification so release notes and component tags describe the exact code that ships.

## non-goals

- Change the lifecycle stage or edit versions and changelogs by hand.
- Publish a registry package, tag an uncertified commit, or deploy the documentation from this slice.

## slices

- global_gate: none

### S1 — Regenerate and validate the final release candidate
- **Status**: review
- **DependsOn**: [c-c55d8791 S1, x-94888613 S1]
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Run the existing Release Engine against the reviewed integration head and the last exact protected release. Keep all existing publication receipts and the deferred PHP adoption. Use a fresh exact hosted certification for promotion.
- acceptance:
  - "Run `bun run release:plan --json` against the refreshed source. It still derives YamPdf 0.32.0 pre-alpha and computes component versions from the last protected release."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, verifying the generated notes include the shared-theme fix, the second run is byte-idempotent, and prior public Git and registry evidence is unchanged."
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail` for the mechanically refreshed candidate."
- review-state: in_review
- review-implementer: gpt-6-luna
- shipped-in: `8f96119dde47`

## acceptance

- Run `bun run release:plan --json` against the refreshed source. It still derives YamPdf 0.32.0 pre-alpha and computes component versions from the last protected release.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, verifying the generated notes include the shared-theme fix, the second run is byte-idempotent, and prior public Git and registry evidence is unchanged.
- Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail` for the mechanically refreshed candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T19:31:59.867Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-f5f8c7f8-all-G2/work"}
