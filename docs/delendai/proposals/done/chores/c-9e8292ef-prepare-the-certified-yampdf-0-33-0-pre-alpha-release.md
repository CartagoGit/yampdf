---
id: c-9e8292ef
title: "Prepare the certified YamPdf 0.33.0 pre-alpha release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T02:03:36.598Z
shipped-in:
  - "ec56a062c885"
---

# c-9e8292ef — Prepare the certified YamPdf 0.33.0 pre-alpha release

## goal

Prepare the normal pre-alpha release and its component manifests and changelogs for an exact protected promotion.

## why

The owner reconfirmed pre-alpha as the active stage. The previous published alpha remains in Git and npm history. The normal deterministic release plan now selects 0.33.0 and TS 0.14.0.

## non-goals

- Advance the lifecycle, alter public historical releases, or write registry tags during preparation.
- Publish a registry other than the separately authorized npm OIDC workflow after exact certification.

## slices

- global_gate: none

### S1 — Stamp and verify the mechanical 0.33.0 pre-alpha candidate
- **Status**: done
- **DependsOn**: [x-21177930 S1, x-bf692c19 S1]
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Use the normal release plan with no prerelease preview flag, after integration of the lifecycle gate. Let the canonical engine compute versions and regenerate compatibility metadata, core ranges and changelogs. Pin unchanged component adoptions and retain the actual previously published alpha receipt. The later protected workflow will promote only the exact certified candidate.
- acceptance:
  - "Run `bun run release:plan --json` on the integration source. Expect pre-alpha, project 0.33.0 and TS 0.14.0 with no blockers. Verify the prior alpha remains historical and component versions match the plan."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` and commit only generated files. Re-run it for a clean tracked tree and check numeric core 0.13.0 is inside the mechanically updated TS and Python ranges."
  - "Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck` and `bun run validate`. Keep release promotion blocked until GitHub certifies the exact resulting develop SHA."
- ledger: {"activeMs":102201,"agent":"gpt-6.2-sol","at":"2026-12-16T02:07:09.201Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-9e8292ef-S1/prepare-the-certified-yampdf-0-33-0-pre-alpha","wallMs":102201}
- shipped-in: `ec56a062c885`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ec56a062c885, validate exit 0 and tests 208/208 claimed, no recorded run cited; acceptance 3/3: (1) release:plan reported pre-alpha, project 0.33.0, TS 0.14.0, numeric core 0.13.0 adoption, and no blockers; prior alpha remains historical (2) prepare.script --json ran twice with changes [] both times and clean tracked tree; generated TS/Python ranges contain core 0.13.0 (3) release engine tests passed 208/208 with 1240 expectations; bun run typecheck and bun run validate passed — Genuine Luna review on canonical delivery 1948cb919; mechanical pre-alpha candidate only, no alpha or release manipulation.

## acceptance

- Run `bun run release:plan --json` on the integration source. Expect pre-alpha, project 0.33.0 and TS 0.14.0 with no blockers. Verify the prior alpha remains historical and component versions match the plan.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` and commit only generated files. Re-run it for a clean tracked tree and check numeric core 0.13.0 is inside the mechanically updated TS and Python ranges.
- Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck` and `bun run validate`. Keep release promotion blocked until GitHub certifies the exact resulting develop SHA.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T02:03:43.201Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-9e8292ef-all/work"}
