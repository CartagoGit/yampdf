---
id: c-003afc91
title: "Prepare the YamPdf 0.30.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T09:11:18.952Z
shipped-in:
  - "cb1a9c20be5b"
---

# c-003afc91 — Prepare the YamPdf 0.30.0 pre-alpha release candidate

## goal

Prepare the next mechanical project and component release after approved Preview branding/theme and image-quality hardening, native large merge evidence, and bounded catalog parity.

## why

Project v0.29.0 and npm 0.11.10 are public. The release plan computes v0.30.0 pre-alpha. The candidate must preserve Composer's certified worker range and identify optional catalog capability correctly until Packagist adopts a newer released worker.

## non-goals

- Promote an uncertified candidate, alter version policy, or deploy Pages to production.
- Publish to a registry beyond the authorized gated npm route.

## slices

- global_gate: none

### S1 — Generate and validate the prepared candidate with linked changelogs
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Recompute scope from the current exact reviewed candidate before applying the Release Engine. Only the normal GitHub protected promotion and release orchestration can publish. Track PHP worker adoption separately from the project core advance.
- acceptance:
  - "Run `bun run release:plan --json` on the exact candidate base after every included source change is independently approved. Preserve the mechanically derived 0.30.0 pre-alpha transition and record each component version."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that exact source and verify the tracked tree is byte-identical after the second invocation. Project and component changelogs link version changes to the exact source."
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail`. Verify Composer's adopted worker satisfies its generated range, a genuine offline fallback worker preserves default inspection and reports an explicit unsupported catalog, and the new worker returns the catalog."
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` to verify the exact candidate gate logic before using the protected promotion. Promotion checks remain mandatory before the actual Git tag and authorized npm action."
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/release_gates.spec.ts @982b3e1
- ledger: {"activeMs":66568,"agent":"gpt-6-luna","at":"2026-12-15T09:22:20.568Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-003afc91-S1/prepare-prealpha-0-30-0","wallMs":66568}
- shipped-in: `cb1a9c20be5b`
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/release_gates.spec.ts @982b3e1
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: minimax-m3.1-flash
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/release_gates.spec.ts @982b3e1
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/release_gates.spec.ts @982b3e1
- review-log: approved by minimax-m3.1-flash — verified at cb1a9c20be5b, validate exit 0 and tests 225/225 claimed, no recorded run cited; acceptance 4/4: (1) Ran in minimax G10: plan exit0; project nextVersion0.30.0 stage pre-alpha. Candidate cb1a9c20be5b verified ancestor of G10 HEAD. (2) Ran prepare twice in G10: both exit0; tracked porcelain status hash remained d41d8cd98f00b204e9800998ecf8427e before/after, state.json and compatibility.json M… (3) bun run validate PASS exit0. Full release-engine suite in G10:183 pass,0 fail,1130 expect,exit0 in79.60s. (4) Quiet rerun of exact release-gates suite in G10:42 pass,0 fail,157 expect,exit0 in12.06s. — Candidate cb1a9c20be5b verified ancestor of G10 HEAD. All four acceptance criteria green in G10.

## acceptance

- Run `bun run release:plan --json` on the exact candidate base after every included source change is independently approved. Preserve the mechanically derived 0.30.0 pre-alpha transition and record each component version.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that exact source and verify the tracked tree is byte-identical after the second invocation. Project and component changelogs link version changes to the exact source.
- Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail`. Verify Composer's adopted worker satisfies its generated range, a genuine offline fallback worker preserves default inspection and reports an explicit unsupported catalog, and the new worker returns the catalog.
- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` to verify the exact candidate gate logic before using the protected promotion. Promotion checks remain mandatory before the actual Git tag and authorized npm action.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T09:11:24.971Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-003afc91-all-G2/prepare-prealpha-0-30-0"}
