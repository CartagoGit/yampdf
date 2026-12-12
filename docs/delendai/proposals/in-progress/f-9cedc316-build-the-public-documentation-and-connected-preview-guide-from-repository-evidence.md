---
id: f-9cedc316
title: "Build the public documentation and connected Preview guide from repository evidence"
kind: feat
status: in-progress
type: proposal
track: docs
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T12:43:53.277Z
---

# f-9cedc316 — Build the public documentation and connected Preview guide from repository evidence

## goal

Build a bilingual static documentation app with accurate distribution records, runnable examples and a clear handoff to the local Preview workspace.

## why

There is no Pages documentation app or public registry publication dashboard. Package targets, version linkage, verified runtime combinations and operations are spread across the release registry, state, compatibility, support matrix and native capability descriptors. The owner wants one usable site that links to Preview with a meaningful initial state and clearly reports whether an example is illustrative or actually executed.

## non-goals

- Do not enable GitHub Pages or deploy production in this proposal without explicit owner authorization.
- Do not copy version numbers, capabilities, themes or registry status into a second editable source.
- Do not fetch a loopback service from the public origin, weaken Preview Host/Origin checks or imply that PHP, Python or the native worker runs on a static page.
- Do not place secrets, local filesystem paths, unpublished artifacts or private documents in site state or the generated public build.

## slices

- global_gate: none

### S1 — Build the static site and generate the installation matrix
- **Status**: pending
- **Files**: `new:apps/docs/package.json`, `new:apps/docs/astro.config.mjs`, `new:apps/docs/src/pages/index.astro`, `new:apps/docs/src/pages/distribution.astro`, `new:apps/docs/src/layouts/site.layout.astro`, `new:apps/docs/src/data/distribution.service.ts`, `new:apps/docs/src/i18n/site.constant.ts`, `new:apps/docs/src/styles/base.scss`, `new:apps/docs/tests/distribution.spec.ts`, `bun.lock`, `package.json`
- **Gate**: e2e
- **Decisions**: Use an Astro static build with a configurable GitHub Pages base path and semantic navigation. Derive package identity, target channels, released versus published versions and claims from the existing registry, release ledger, compatibility facts and support matrix. Show linked evidence and local install context in English and Spanish. Use existing brand assets and meaningful readable layouts with light, dark and brand themes. No remote call is needed to generate release status.
- acceptance:
  - "`bun test apps/docs/tests/distribution.spec.ts --bail` verifies unpublished, verified marketplace and local-only states without hardcoded version data, including Spanish and per-platform qualifiers."
  - "`bun run docs:build` builds a static site below a project base path with accessible links to operations, distribution and installation. `bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @c4ffec5
- ledger: {"activeMs":158000,"agent":"gpt-5.6-luna","at":"2026-12-12T13:12:04.568Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-9cedc316-S1/build-the-public-documentation-and-connected","wallMs":764432}

### S2 — Carry language, operation, example and theme between the guide and Preview
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `new:apps/docs/src/pages/playground.astro`, `new:apps/docs/src/components/playground.component.astro`, `new:apps/docs/tests/playground.spec.ts`, `new:libs/capabilities/preview-link.model.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Build exact language-specific code and capability facts from the shared catalog. Show generated example results as prebuilt examples and allow the selected state to open the corresponding real local workspace via a validated allowlist of public identifiers. Apply operation, language, example and theme reproducibly after the local catalog is ready. Refuse unknown IDs and never carry HTML, paths, callback code or credentials in URLs. Explain actual execution context clearly in both locales.
- acceptance:
  - "`bun test apps/docs/tests/playground.spec.ts --bail` exercises portable links under the Pages base, code generation, hostile or unknown link values and truthful example labels."
  - "`bun test apps/preview/tests/browser.spec.ts --timeout 120000 --bail` proves a deep link restores the same four settings into local Preview through the normal capability initialization and preserves its otherwise existing local behavior."

### S3 — Certify the Pages build and document its activation
- **Status**: pending
- **DependsOn**: [S1, S2]
- **Files**: `new:.github/workflows/docs.yml`, `new:apps/docs/README.md`, `README.md`
- **Gate**: type
- **Decisions**: Exercise the static project build and produce an inspectable Actions artifact. Record the repository owner activation step and keep it separate from registry or production publication. Link to the local documentation build until a real public URL is verified.
- acceptance:
  - "`bun run docs:build` and `bun run validate` prove a reproducible documented build, correct internal links and a valid workflow with no deploy invocation."

## acceptance

- `bun test apps/docs/tests/distribution.spec.ts --bail` verifies unpublished, verified marketplace and local-only states without hardcoded version data, including Spanish and per-platform qualifiers.
- `bun run docs:build` builds a static site below a project base path with accessible links to operations, distribution and installation. `bun run typecheck` and `bun run validate` exit zero.
- `bun test apps/docs/tests/playground.spec.ts --bail` exercises portable links under the Pages base, code generation, hostile or unknown link values and truthful example labels.
- `bun test apps/preview/tests/browser.spec.ts --timeout 120000 --bail` proves a deep link restores the same four settings into local Preview through the normal capability initialization and preserves its otherwise existing local behavior.
- `bun run docs:build` and `bun run validate` prove a reproducible documented build, correct internal links and a valid workflow with no deploy invocation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T12:44:21.310Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-9cedc316-all/work"}
