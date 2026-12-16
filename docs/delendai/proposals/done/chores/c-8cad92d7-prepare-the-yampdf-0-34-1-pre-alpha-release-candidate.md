---
id: c-8cad92d7
title: "Prepare the YamPdf 0.34.1 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T05:49:19.878Z
shipped-in:
  - "d451dff88a9e7751c5cae66f058416699cc75248"
---

# c-8cad92d7 — Prepare the YamPdf 0.34.1 pre-alpha release candidate

## goal

Generate the next numeric patch for the Chromium diagnostic and the packaged Preview readiness regression.

## why

The release engine derives the next patch from the public 0.34.0 tags. The prior npm workflow stopped before publication. This candidate keeps pre-alpha and requires a fresh, exact certification on the corrected Preview test.

## non-goals

- Change the lifecycle stage, publish a tag, or merge to main while preparing versions.
- Change the Git or npm receipt history or deploy GitHub Pages.

## slices

- global_gate: none

### S1 — Regenerate version manifests and changelogs for reviewed fixes
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the normal release engine without a prerelease flag. Pin the verified 0.34.0 Git baseline and the reviewed develop candidate. Preserve the actual public npm 0.14.0 receipt. Use only declared release outputs and hand off the candidate for fresh certification.
- acceptance:
  - "Run `bun run release:plan --json` on canonical develop and verify baseline v0.34.0, pre-alpha, project 0.34.1, and npm candidate 0.14.2 without blockers."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts` twice, comparing the entire generated diff and verifying the recorded Git and npm receipts remain byte-identical."
  - "Run `bun run validate`, `bun run typecheck` and `bun test tools/scripts/release/engine/tests --bail` for the exact generated candidate."
- ledger: {"activeMs":100614,"agent":"gpt-6.2-sol","at":"2026-12-16T05:54:30.614Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-8cad92d7-S1/prepare-the-yampdf-0-34-1-pre-alpha-release","wallMs":100614}
- shipped-in: `f5cb651f1cac`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at d451dff88a9e, validate exit 0 and tests 208/208 claimed, no recorded run cited; acceptance 3/3: (1) Independent plan reported current 0.34.0, next 0.34.1, stage pre-alpha with the expected component plan and no blockers. (2) Both prepares computed 0.34.0 -> 0.34.1 with identical tracked-status hash; ledger retained the 0.14.0 npm receipt. (3) Validate and typecheck passed; release-engine suite passed 208/208 with 1240 expectations. — Genuine independent Luna review of exact delivery d451dff88a9e7751c5cae66f058416699cc75248. Verified pre-alpha plan, two-run idempotence, receipt preservation, validate/typecheck and 208-test release suite. No promotion or publication.

## acceptance

- Run `bun run release:plan --json` on canonical develop and verify baseline v0.34.0, pre-alpha, project 0.34.1, and npm candidate 0.14.2 without blockers.
- Run `bun tools/scripts/release/engine/prepare.script.ts` twice, comparing the entire generated diff and verifying the recorded Git and npm receipts remain byte-identical.
- Run `bun run validate`, `bun run typecheck` and `bun test tools/scripts/release/engine/tests --bail` for the exact generated candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T05:49:30.359Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-8cad92d7-all/work"}
