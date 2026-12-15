---
id: c-c32efc96
title: "Prepare the next pre-alpha Git release for the single npm SDK"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T20:41:52.380Z
shipped-in:
  - "7c090877444ce2fa23837747cf197f869c885d8d"
---

# c-c32efc96 — Prepare the next pre-alpha Git release for the single npm SDK

## goal

Generate the project and component version changes and changelogs for the single npm SDK milestone while retaining pre-alpha maturity and the existing registry publication ledger.

## why

The owner requested a versioned checkpoint. The release engine plans project 0.21.0 and TypeScript 0.11.3 after the one-package install and worker release staging. Prepare the reproducible Git candidate while separately qualifying the native builds.

## non-goals

- Do not attach release assets or stage/publish a registry package.
- Do not claim alpha or production readiness.

## slices

- global_gate: none

### S1 — Generate and certify the next pre-alpha Git candidate metadata
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use only Release Engine generation and retain the prior lastRelease receipt and the published registry map. Prepare candidate versions and changelogs with validated, idempotent output. Promote through the protected exact develop-to-main candidate procedure only after hosted tests and relevant release checks pass.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` identifies the next pre-alpha; running the real preparation twice produces identical generated changes and leaves the published registry map unchanged."
  - "`bun run typecheck` and `bun run validate` exit 0."
- ledger: {"activeMs":112095,"agent":"gpt-6-luna","at":"2026-12-13T20:50:13.095Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-c32efc96-S1/prepare-prealpha-single-npm-version","wallMs":112095}
- shipped-in: `2a8c55521834`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 7c090877444c, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Dry run reported nextVersion 0.21.0 stage pre-alpha; two real preparations produced an identical tree hash with zero changes, and releases/state.json was uncha… (2) bun run typecheck exited 0; bun run validate exited 0 with validate: PASS. — Approved c-c32efc96 S1 at current delivery 7c090877444c (no slice-file delta over 2a8c55521834): deterministic pre-alpha preparation and both gates pass.
- review-attribution: gpt-6-luna from commit 7c090877444c names refs/heads/wip/implement/gpt-6-luna/c-c32efc96-S1/prepare-prealpha-single-npm-version (7c090877444ce2fa23837747cf197f869c885d8d), opened by deepseek-v4.1-flash

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` identifies the next pre-alpha; running the real preparation twice produces identical generated changes and leaves the published registry map unchanged.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T20:41:59.248Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-c32efc96-all/work"}
