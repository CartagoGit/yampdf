---
id: c-8436ffbf
title: "Prepare and certify YamPdf 0.20.0 Git releases"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T12:29:08.961Z
shipped-in:
  - "cddf36fd666da3e3e16377c034284f7dd2369b53"
---

# c-8436ffbf — Prepare and certify YamPdf 0.20.0 Git releases

## goal

Generate and verify the YamPdf 0.20.0 pre-alpha Git candidate and its component changelogs with the standard Release Engine.

## why

The deterministic plan from tagged v0.19.0 reports 0.20.0 pre-alpha. The milestone combines runtime fixes, native package source evidence, Preview correctness and stronger checks. Recompute the plan after pending integration before writing release metadata.

## non-goals

- Change the lifecycle stage, upload GitHub Release assets, publish a package to any registry or deploy Pages or production.

## slices

- global_gate: none

### S1 — Prepare a single exact Git-only pre-alpha milestone
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: e2e
- **Decisions**: Generate versions and project/component changelogs mechanically with no stage override, confirm exact expected changed paths and preserve the recorded Git baseline and registry publication state. Qualify the exact candidate slim TAR in the offline toolbox, including generated dependency source notices, and smoke the installed worker. Promote Git metadata only after the current develop revision and main PR pass the exact required checks with covered certification. Generate reciprocal annotated tags and GitHub Releases and reconcile their Git-only receipt separately.
- acceptance:
  - "`bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agree on project stage and component versions. Two real preparations produce identical manifest, compatibility, ledger and changelog bytes in the owned unit."
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts tools/scripts/package/native-notices.spec.ts --bail` verifies exact release metadata, cross-component compatibility and native archive source inventory."
  - "`bun run package` and `bun run smoke` qualify the candidate slim TAR locally with the expected version and installed-worker output."
  - "`bun run validate` and `bun run typecheck` exit 0. Exact hosted PR certification must bind the candidate tree before any Git release promotion."
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @1cee0b2
- ledger: {"activeMs":417257,"agent":"gpt-6.2-sol","at":"2026-12-13T12:38:48.257Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-8436ffbf-S1/prepare-and-certify-yampdf-0-20-0-git-releases","wallMs":417257}
- shipped-in: `ed82db351684`
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @1cee0b2
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @1cee0b2
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @1cee0b2
- review-log: approved by deepseek-v4.1-flash — verified at cddf36fd666d, validate exit 0 and tests 154/154 claimed, no recorded run cited; acceptance 4/4: (1) Plan and dry-run both report nextVersion 0.21.0 stage pre-alpha; two real preparations produced an identical tree hash (no generated diff). (2) Ran once; exit 0, 154 passed, 0 failed, 950 assertions across 13 files. (3) package exited 0 producing yampdf-linux-x64-0.21.0-slim.tar.gz (9.7 MB, sha256 24f9db83...); after provisioning the verified managed engine, smoke exited 0 wit… (4) bun run typecheck exited 0; bun run validate exited 0 with validate: PASS. — Approved c-8436ffbf S1 at current delivery cddf36fd666d (no slice-file delta over ed82db351684): deterministic preparation, 154 release tests, package/smoke and both gates pass.

## acceptance

- `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agree on project stage and component versions. Two real preparations produce identical manifest, compatibility, ledger and changelog bytes in the owned unit.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts tools/scripts/package/native-notices.spec.ts --bail` verifies exact release metadata, cross-component compatibility and native archive source inventory.
- `bun run package` and `bun run smoke` qualify the candidate slim TAR locally with the expected version and installed-worker output.
- `bun run validate` and `bun run typecheck` exit 0. Exact hosted PR certification must bind the candidate tree before any Git release promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T12:29:13.241Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-8436ffbf-all/work"}
