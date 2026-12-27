---
id: x-3f491aa9
title: "Carry SDK links and shipped README changes through registry releases"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T13:53:11.198Z
---

# x-3f491aa9 — Carry SDK links and shipped README changes through registry releases

## goal

Expose the SDK guide and repository on each supported registry and restart exact candidate certification whenever a shipped package README changes.

## why

Live registry reads show missing project links on PyPI and crates.io, no SDK page link on pkg.go.dev and NuGet, and stale Packagist metadata. The Release Engine ignores every Markdown file, so an updated package README alone never reaches its registry.

## non-goals

- Do not write to a registry, change historical tags, add a second PHP repository or extend release classification to unrelated repository docs.

## slices

- global_gate: none

### S1 — Point native package metadata to the shared product docs and SDK source
- **Status**: review
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/dotnet/src/YamPdf.csproj`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run validate` and check each changed manifest with its own parser and public documentation and repository link targets."
- shipped-in: `578bd08d61a5`
- ledger: {"activeMs":381000,"agent":"gpt-6.2-sol","at":"2026-12-27T13:56:54.725Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa9-S1/canonical-public-package-links","wallMs":381000}
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Fingerprint the shipped package README only for artifact versioning
- **Status**: review
- **Files**: `releases/components.json`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` and prove a shipped README changes package identity but not implementation or build hashes, and unrelated Markdown cannot propagate a bump."
  - "Run `bun tools/scripts/release/engine/plan.script.ts --json` against current history and verify exact independent package versions remain mechanically computed."
- shipped-in: `40b56040a1ee`
- ledger: {"activeMs":377000,"agent":"gpt-6.2-sol","at":"2026-12-27T13:59:36.026Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa9-S2/shipped-readme-release-fingerprint","wallMs":377000}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/fingerprint.spec.ts @54041d7

## acceptance

- Run `bun run validate` and check each changed manifest with its own parser and public documentation and repository link targets.
- Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` and prove a shipped README changes package identity but not implementation or build hashes, and unrelated Markdown cannot propagate a bump.
- Run `bun tools/scripts/release/engine/plan.script.ts --json` against current history and verify exact independent package versions remain mechanically computed.
