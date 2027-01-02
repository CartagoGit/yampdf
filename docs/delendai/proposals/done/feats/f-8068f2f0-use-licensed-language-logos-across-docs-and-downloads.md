---
id: f-8068f2f0
title: "Use licensed language logos across Docs and Downloads"
kind: feat
status: done
type: proposal
track: apps
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:12:59.111Z
shipped-in:
  - "efe0cb94fb499ec2cfdd6074cd5eb85e19f20f57"
---

# f-8068f2f0 — Use licensed language logos across Docs and Downloads

## goal

Bundle the owner-provided Devicon v2.17.0 language logos unchanged with license and SHA-256 provenance, validate their SVG content, centralize language icon aliases and URLs, publish the assets for Docs under the site base, and use the logos in the downloads chart with light and dark contrast.

## why

Downloads and the docs surface need clear language identification. The owner supplied the exact pinned Devicon source files and authorized their use with the original license; one shared mapping avoids duplicated path logic and preserves package/app branding boundaries.

## non-goals

- Do not edit apps/docs/src/components
- Do not edit apps/docs/src/styles/base.scss
- Do not edit apps/docs/src/client/site-controls.ui.ts
- Do not edit apps/downloads/src/components/downloads-view.component.tsx
- Do not edit apps/docs/tests/downloads.spec.ts
- Do not change existing SDK or installation logo consumers
- Do not modify the downloaded SVG contents

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `new:assets/languages/c.svg`, `new:assets/languages/cplusplus.svg`, `new:assets/languages/csharp.svg`, `new:assets/languages/dotnetcore.svg`, `new:assets/languages/go.svg`, `new:assets/languages/java.svg`, `new:assets/languages/javascript.svg`, `new:assets/languages/kotlin.svg`, `new:assets/languages/php.svg`, `new:assets/languages/python.svg`, `new:assets/languages/ruby.svg`, `new:assets/languages/rust.svg`, `new:assets/languages/typescript.svg`, `new:assets/languages/LICENSE`, `new:assets/languages/SOURCE.md`, `new:libs/app-shell/language-icons.constant.ts`, `new:libs/app-shell/tests/language-icons.spec.ts`, `apps/docs/src/server/build.script.ts`, `apps/downloads/src/components/downloads-chart.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `new:apps/downloads/tests/downloads-chart.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test libs/app-shell/tests/language-icons.spec.ts apps/downloads/tests/downloads-chart.spec.ts` validates source hashes and SVG safety, all aliases, inherited-key rejection, /yampdf/ URLs, and neutral logo contrast across all six themes"
  - "`bun run typecheck` passes"
- shipped-in: `efe0cb94fb49`
- ledger: {"activeMs":199711,"agent":"gpt-6-luna","at":"2026-12-30T17:23:56.711Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-8068f2f0-S1/use-licensed-language-logos-across-docs-and","wallMs":199711}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass libs/app-shell/tests/language-icons.spec.ts,apps/downloads/tests/downloads-chart.spec.ts @d4c8017
- review-log: approved by gpt-6.3-astra — verified at efe0cb94fb49, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 2/2: (1) Icon and chart suites passed. Inspected Devicon v2.17.0 provenance and pinned php.svg sha256 f22619a19c99a123e4678d71826f65f223721a739631dff46de39827c9ee0633. … (2) Typecheck passed in g12-types.log with identical product and test sources at 5c3dc6c17. — Review of shipped changes and current code at 5c3dc6c17, release-0.77.0/g13-tests.log and g13-starter.log. Validation and typecheck at a7dd9b73b, no source changes since (only review records).

## acceptance

- `bun test libs/app-shell/tests/language-icons.spec.ts apps/downloads/tests/downloads-chart.spec.ts` validates source hashes and SVG safety, all aliases, inherited-key rejection, /yampdf/ URLs, and neutral logo contrast across all six themes
- `bun run typecheck` passes

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-30T17:13:04.637Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-8068f2f0-all-G2/work"}
