---
id: c-1ed4c10b
title: "Prepare the YamPdf 0.29.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T03:44:14.329Z
shipped-in:
  - "e405afd64c4d34068ea4f8c5b293886dc6430532"
---

# c-1ed4c10b — Prepare the YamPdf 0.29.0 pre-alpha release candidate

## goal

Prepare the next mechanical pre-alpha release after the buffered merge, editable text form preservation and verified Composer worker provisioning changes.

## why

The project is published at v0.28.0 and the engine plans v0.29.0. The proposed PHP source package must keep the actual core selected by its pinned published worker manifest while the project core advances.

## non-goals

- Change the versioning rules or edit generated versions by hand.
- Promote an uncertified candidate, register new packages, or publish to a registry beyond the authorized gated npm route.

## slices

- global_gate: none

### S1 — Generate and validate the prepared candidate with linked changelogs
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Prepare only after the PHP worker adoption correction has landed. Use the existing Release Engine and protected promotion route. Keep Git publication and the registry proofs bound to their exact validated commits.
- acceptance:
  - "Run `bun run release:plan --json` on the exact candidate base and verify the pre-alpha project and component changes are all computed by the Release Engine."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on the exact candidate base and verify the tracked tree is byte-identical after the second invocation, with project and component changelogs present."
  - "Run `bun run validate` and the existing Composer root compatibility fixture, then prove a copied ordinary Composer install performs a real cold merge and repeats offline with the exact admitted worker from the prepared source."
  - "Run `bun test tools/scripts/release/engine/tests --bail` for direct release-engine and provenance coverage. Save validation and consumer evidence for the exact candidate, before invoking the normal protected release PR route."
- ledger: {"activeMs":38049,"agent":"gpt-6-luna","at":"2026-12-15T05:06:20.049Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-1ed4c10b-S1/prepare-0-29","wallMs":38049}
- shipped-in: `7cf9c4ce7c70`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at e405afd64c4d, validate exit 0 and tests 182/182 claimed, no recorded run cited; acceptance 4/4: (1) Plan evidence at .cache/yampdf/checkpoints/release-0.29.0/prepared-composer.os2cFu/plan.json computes project 0.28.0 -> 0.29.0 at stage pre-alpha and component… (2) Prepare evidence is at .cache/yampdf/checkpoints/release-0.29.0/prepared-composer.os2cFu/first-prepare.json and second-prepare.json. The exact prepared commit … (3) final-candidate-local-gates.log records validate PASS and typecheck pass. final-mechanical-composer-fixture.log records 1 pass and 14 assertions. cold.json and… (4) final-mechanical-release-suite.log records 182 pass, 0 fail, and 1118 expect() calls across 12 files. final-candidate-local-gates.log and final-mechanical-comp…

## acceptance

- Run `bun run release:plan --json` on the exact candidate base and verify the pre-alpha project and component changes are all computed by the Release Engine.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on the exact candidate base and verify the tracked tree is byte-identical after the second invocation, with project and component changelogs present.
- Run `bun run validate` and the existing Composer root compatibility fixture, then prove a copied ordinary Composer install performs a real cold merge and repeats offline with the exact admitted worker from the prepared source.
- Run `bun test tools/scripts/release/engine/tests --bail` for direct release-engine and provenance coverage. Save validation and consumer evidence for the exact candidate, before invoking the normal protected release PR route.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T03:44:20.340Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-1ed4c10b-all-G2/work"}
