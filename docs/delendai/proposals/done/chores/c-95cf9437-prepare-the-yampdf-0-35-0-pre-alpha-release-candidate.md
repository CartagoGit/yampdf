---
id: c-95cf9437
title: "Prepare the YamPdf 0.35.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T05:03:33.354Z
shipped-in:
  - "eeeb8e552"
---

# c-95cf9437 — Prepare the YamPdf 0.35.0 pre-alpha release candidate

## goal

Generate the numeric pre-alpha minor from the verified native file merge, Preview 150000-file pipeline and reviewed robustness updates.

## why

The mechanical release plan detects a changed neutral file-merge receipt and protocol with prior public 0.34.1 as Git baseline, therefore the next numeric minor is 0.35.0. Preserve actual prior npm 0.14.2 receipt and lifecycle policy. The candidate must be prepared and certified at the exact reviewed integration SHA before guarded release promotion.

## non-goals

- Do not advance the lifecycle stage, publish a tag, deploy Pages, or merge to main while preparing versions.
- Do not alter historical release receipts or publish other registries.

## slices

- global_gate: none

### S1 — Regenerate version manifests and changelogs for reviewed deliveries
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use normal deterministic release engine with no prerelease flag, exact Git v0.34.1 baseline and final reviewed develop. Generate component notes and compatibility versions from the single registry. Preserve Git/npm receipt history and require exact candidate certification before promotion.
- acceptance:
  - "Run `bun run release:plan --json` on final reviewed canonical develop; verify v0.34.1 baseline, pre-alpha, project 0.35.0, candidate npm 0.15.0 and Preview 0.7.0 without blockers."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts` twice, compare entire generated diff, verify historical Git and npm receipts unchanged, and verify expected generated component manifests and changelogs."
  - "Run `bun run validate`, `bun run typecheck` and `bun test tools/scripts/release/engine/tests --bail` on exact generated candidate."
- ledger: {"activeMs":68945,"agent":"gpt-6.2-sol","at":"2026-12-20T05:09:16.945Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-95cf9437-S1/prepare-the-yampdf-0-35-0-pre-alpha-release","wallMs":68945}
- shipped-in: `61c16b32dade`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at eeeb8e552, validate exit 0 and tests 208/208 claimed, no recorded run cited; acceptance 3/3: (1) independently read final reviewed plan at 63314dc57: baseline 0.34.1, stage pre-alpha, project 0.35.0, TS 0.15.0, Preview 0.7.0; no blockers in recorded plan (2) prepare-first.diff and prepare-second.diff compare byte-identically; prior-receipts.json matches canonical releases/state.json for every field except versions;… (3) exact candidate release engine suite passed 208/208, validate PASS, typecheck PASS — Independent review against canonical release candidate eeeb8e552 from source 61c16b32d. Confirmed plan versions/stage, deterministic two-pass prepare bytes, prior receipt preservation except intended current versions, component version manifests and changelogs. Independently reran 208 release engine tests (1240 assertions), bun run validate, and bun run typecheck successfully. No publication or deployment.

## acceptance

- Run `bun run release:plan --json` on final reviewed canonical develop; verify v0.34.1 baseline, pre-alpha, project 0.35.0, candidate npm 0.15.0 and Preview 0.7.0 without blockers.
- Run `bun tools/scripts/release/engine/prepare.script.ts` twice, compare entire generated diff, verify historical Git and npm receipts unchanged, and verify expected generated component manifests and changelogs.
- Run `bun run validate`, `bun run typecheck` and `bun test tools/scripts/release/engine/tests --bail` on exact generated candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T05:03:39.675Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-95cf9437-all/work"}
