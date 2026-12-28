---
id: x-c7e1fbc3
title: "Adopt the certified 0.46.0 worker for Go and .NET independent releases"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:34:19.545Z
---

# x-c7e1fbc3 — Adopt the certified 0.46.0 worker for Go and .NET independent releases

## goal

Bring the next Go and .NET packages onto the exact certified Core 0.17.1 runtime and admit their independent next component versions through ordinary releases.

## why

Go and .NET still pin Core 0.15.0 from project 0.37.0. Their newer 0.2.10 tags were carried past a release that deferred public distribution. A normal new component release with the latest qualified worker can publish both without altering historical tags or archives.

## non-goals

- No historical retagging, manual package publication or hand-edited version numbers.
- No ownership changes for package registries.

## slices

- global_gate: none

### S1 — Upgrade both managed worker pins and validate isolated consumers
- **Status**: review
- **Files**: `product/yampdf/bindings/go/worker-assets.json`, `product/yampdf/bindings/go/worker_assets_test.go`, `product/yampdf/bindings/dotnet/src/worker-assets.json`, `releases/compatibility.json`
- **Gate**: none
- **Decisions**: Reuse the exact published worker manifest after matching all eight public asset sizes and digests, build receipts, annotated project tag and Core release. Regenerate compatibility from the two admitted pins and let the release engine calculate the independent component patches and resolver tags.
- acceptance:
  - "Run `bun tools/scripts/release/engine/compatibility.script.ts --check` and `bun run validate` with the exact admitted worker manifest."
  - "Scenario: the isolated Go managed worker contract installs the released worker and browser, renders and merges real PDFs, and repeats with networking disabled."
  - "Scenario: a private ordinary NuGet package installation pins the same certified worker, renders and merges real PDFs, and repeats with networking disabled."
- shipped-in: `e73644be9c98`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/compatibility.script.ts --check` and `bun run validate` with the exact admitted worker manifest.
- Scenario: the isolated Go managed worker contract installs the released worker and browser, renders and merges real PDFs, and repeats with networking disabled.
- Scenario: a private ordinary NuGet package installation pins the same certified worker, renders and merges real PDFs, and repeats with networking disabled.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":377000,"agent":"gpt-6.2-sol","at":"2026-12-28T00:34:27.569Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-c7e1fbc3-all/adopt-certified-0-46-0-worker-for-go-and-dotnet","wallMs":377000}
