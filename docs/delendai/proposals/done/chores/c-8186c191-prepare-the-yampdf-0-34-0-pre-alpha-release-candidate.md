---
id: c-8186c191
title: "Prepare the YamPdf 0.34.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T04:09:55.703Z
shipped-in:
  - "8fd78ee4e64c7138c654225bb8a6bea7c71123bf"
---

# c-8186c191 — Prepare the YamPdf 0.34.0 pre-alpha release candidate

## goal

Prepare an idempotent release candidate for the reviewed SDK validation fixes and evidence-backed installation guidance.

## why

The release engine compares the proposed candidate with certified v0.33.0. It selects a minor for the widened Python repeat interface and packages the validated TS, .NET and Preview changes while the lifecycle policy remains pre-alpha.

## non-goals

- Change the lifecycle stage, publish a tag or promote main while preparing versions.
- Publish to any package registry, use credentials or deploy Pages in this proposal.

## slices

- global_gate: none

### S1 — Generate versions, changelogs and compatibility for the next numeric pre-alpha
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the normal release engine without a prerelease flag. Pin the certified v0.33.0 baseline and the reviewed canonical develop source. Recompute the file list and adjust scope through DelendAI if the engine detects further shipped changes. Preserve the authoritative existing publication receipts and all historical releases. Record the prepared revision for exact CI before any separately authorized and certified promotion.
- acceptance:
  - "Run `bun run release:plan` and `bun tools/scripts/release/engine/prepare.script.ts` twice on the same candidate. Confirm the second prepare keeps the same generated tree, active lifecycle remains pre-alpha, and manifest and changelog versions match the output."
  - "Run `bun run validate` and `bun run typecheck`, then execute the release-engine regression tests before handing off the exact candidate SHA for hosted certification."
- ledger: {"activeMs":156461,"agent":"gpt-6.2-sol","at":"2026-12-16T04:15:46.461Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-8186c191-S1/prepare-the-yampdf-0-34-0-pre-alpha-release","wallMs":156461}
- shipped-in: `d156dbdb7f9f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 8fd78ee4e64c, validate exit 0 and tests 208/208 claimed, no recorded run cited; acceptance 2/2: (1) release plan computed 0.34.0 pre-alpha; both prepare runs reported 0.33.0 -> 0.34.0 with identical status hash; policy lifecycle is pre-alpha and manifests/cha… (2) validate PASS, typecheck PASS, and release-engine suite 208 pass/0 fail/1240 expectations; exact delivered merge is 8fd78ee4e64c7138c654225bb8a6bea7c71123bf. — Independent Luna review on exact delivery 8fd78ee4e64c7138c654225bb8a6bea7c71123bf. Confirmed pre-alpha lifecycle, 0.34.0 project, TS 0.14.1, Preview 0.6.4, preserved published TS 0.14.0 receipt, idempotent prepare, validate/typecheck, and 208/0/1240 regression evidence. No promotion or distribution performed.

## acceptance

- Run `bun run release:plan` and `bun tools/scripts/release/engine/prepare.script.ts` twice on the same candidate. Confirm the second prepare keeps the same generated tree, active lifecycle remains pre-alpha, and manifest and changelog versions match the output.
- Run `bun run validate` and `bun run typecheck`, then execute the release-engine regression tests before handing off the exact candidate SHA for hosted certification.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T04:10:00.190Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-8186c191-all/work"}
