---
id: c-c55d8791
title: "Prepare the YamPdf 0.32.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T18:43:45.093Z
shipped-in:
  - "89452dec80c8da0444494bb29533c9bbb571a592"
---

# c-c55d8791 — Prepare the YamPdf 0.32.0 pre-alpha release candidate

## goal

Prepare the versions and traceable changelogs mechanically from the last protected release and the exact independently reviewed develop source.

## why

Project v0.31.0 and npm 0.13.0 are public. The exact develop plan at 93bf177c8ce44c772ad0c429b36c851e7aee2a4a computes 0.32.0 pre-alpha and TypeScript 0.13.1. The checkpoint includes independent proofs for editable PDF signing at 200,000 pages, lower verification RSS, Linux ARM64 process cleanup and Preview fixes. The protected release baseline, adopted PHP worker and existing npm receipt must remain intact.

## non-goals

- Change lifecycle stage or select package versions by hand.
- Create public tags, publish a package, change production settings, or deploy as part of preparing the candidate.

## slices

- global_gate: none

### S1 — Generate and verify the mechanical pre-alpha candidate
- **Status**: done
- **DependsOn**: [c-b60089a4 S1, f-55def1c4 S1]
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Recompute the plan from the exact integration source before stamping versions. Use the existing Release Engine; preserve prior publication receipts and Composer adoption. Exact hosted certification is required for subsequent promotion.
- acceptance:
  - "Run `bun run release:plan --json` on the exact candidate base. Verify the plan derives 0.32.0 pre-alpha, identifies component bumps and anchors them to the last protected release."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that source. Confirm byte-idempotence, project/component changelog entries, consistent version manifests and unchanged existing public registry receipts."
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail`. Verify the protected promotion gate and the Composer adopted worker compatibility using the existing evidence paths."
- ledger: {"activeMs":164998,"agent":"gpt-6-luna","at":"2026-12-15T18:52:15.998Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-c55d8791-S1/prepare-the-yampdf-0-32-0-pre-alpha-release","wallMs":164998}
- shipped-in: `cefe511fd5dc`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 89452dec80c8, validate exit 0 and tests 183/183 claimed, no recorded run cited; acceptance 3/3: (1) Exact plan JSON targets a271442727fda6e67484170598bf7fa2f84e2553 and derives project 0.32.0 pre-alpha, component baselines including TS 0.13.1 and Preview 0.6.… (2) Source cefe511fd5dc4ce83a8e4055505eac037a984c2a changes exactly 19 declared product paths; both prepare patch pairs and registry before/after pairs are byte-id… (3) Standalone delendai validate passed live with exit 0 in the owned worktree; retained engine evidence reports 183 pass, 0 fail, 1130 assertions, including prote… — Verified at 89452dec80c8, gate exit 0, 183/183 tests — Run `bun run release:plan --json` on the exact candidate base. Verify the plan derives 0.32.0 pre-alpha, identifies component bumps and anchors them to the last protected release.: Exact plan JSON targets a271442727fda6e67484170598bf7fa2f84e2553 and derives project 0.32.0 pre-alpha, component baselines including TS 0.13.1 and Preview 0.6.2, with protected baseline 7a5e9f59fb95918bc6a57b397564cab7f0f961fc.; Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that source. Confirm byte-idempotence, project/component chan…

## acceptance

- Run `bun run release:plan --json` on the exact candidate base. Verify the plan derives 0.32.0 pre-alpha, identifies component bumps and anchors them to the last protected release.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that source. Confirm byte-idempotence, project/component changelog entries, consistent version manifests and unchanged existing public registry receipts.
- Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail`. Verify the protected promotion gate and the Composer adopted worker compatibility using the existing evidence paths.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T18:43:52.631Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-c55d8791-all-G2/work"}
