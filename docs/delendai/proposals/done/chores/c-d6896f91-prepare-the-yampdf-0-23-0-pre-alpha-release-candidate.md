---
id: c-d6896f91
title: "Prepare the YamPdf 0.23.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:11:48.666Z
shipped-in:
  - "be7b97abc55b"
---

# c-d6896f91 — Prepare the YamPdf 0.23.0 pre-alpha release candidate

## goal

Generate deterministic release and changelog metadata for the exact integrated candidate containing verified Sass provisioning, worker environment hardening, selected-SDK Preview proof and the Downloads app.

## why

The release engine calculates YamPdf 0.23.0 pre-alpha from develop 311212da1. The next npm package is 0.11.6, and the newly registered Downloads app starts at 0.1.0. Stage this material increment for the protected promotion route. Preserve recorded public registry receipts and leave lifecycle unchanged.

## non-goals

- Changing the lifecycle stage or publishing to any registry outside the authorized npm workflow.
- Creating tags or GitHub Releases before successful certification of the exact promotion commit.

## slices

- global_gate: none

### S1 — Generate the release candidate with its component changelogs
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine against the exact integrated candidate. Compare two runs of prepare and require identical tracked bytes and unchanged past publication receipts. Certify the resulting source before opening the protected develop-to-main promotion. Keep Git release notes and asset links mechanically derived from the exact promoted ledger.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` is idempotent and preserves the previous public registry receipts."
  - "`bun run validate` confirms registry, version ledger, changelog and compatibility alignment after preparation."
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` proves exact candidate gates still apply."
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @5caa2d0
- ledger: {"activeMs":101818,"agent":"gpt-6-luna","at":"2026-12-14T06:16:58.818Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-d6896f91-S1/prepare-0-23-0","wallMs":101818}
- shipped-in: `be7b97abc55b`
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @5caa2d0
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @5caa2d0
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/release_gates.spec.ts @5caa2d0
- review-log: approved by mai-code-2-flash — verified at be7b97abc55b, validate exit 0 and tests 33/33 claimed, no recorded run cited; acceptance 3/3: (1) Ran the exact command TWICE in the review worktree (mai-code-2-flash-batch-all-g37): both exit 0. Run outputs are byte-identical (diff clean, IDEMPOTENT_OUTPUT… (2) Ran immediately after the two prepare runs: exit 0 with verdict "validate: PASS" — registry, version ledger, changelog and compatibility alignment confirmed on… (3) Ran exactly as declared: exit 0 with 33 pass, 0 fail, 136 expect() calls (1.2s) — the exact-candidate gate rows all green. — All three acceptance commands executed verbatim in the review worktree at the tree containing delivery be7b97abc55b (ancestor of HEAD). Gate type additionally green: bun run typecheck exit 0. Non-goals hold: prepare writes only the declared release files, no publication is attempted (dryRun false, changes empty on the delivered tree), receipts untouched.

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --json` is idempotent and preserves the previous public registry receipts.
- `bun run validate` confirms registry, version ledger, changelog and compatibility alignment after preparation.
- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` proves exact candidate gates still apply.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T06:11:53.947Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-d6896f91-all-G2/prepare-0-23-0"}
