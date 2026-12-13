---
id: f-9cedc316
title: "Build the public documentation and connected Preview guide from repository evidence"
kind: feat
status: done
type: proposal
track: docs
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T12:43:53.277Z
shipped-in:
  - "1a41ea894173c204101eeed9a9d5fa7c74406f13"
  - "55a3306fd17a313a506d4fd38b756e96b7b43d60"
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
- **Status**: done
- **Files**: `apps/docs/package.json`, `apps/docs/tsconfig.json`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/server/dev.script.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/data/distribution.service.ts`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `bun.lock`, `package.json`
- **Gate**: e2e
- **Decisions**: Record the integrated Preact replacement for this slice. Build with Bun and Preact, matching Preview. Derive installed versus released components and platform eligibility from the canonical catalog and support matrix. Verify English and Spanish, configurable GitHub Pages base path and repository brand assets in the static build.
- acceptance:
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts` proves generated release status, both locales, published versus local targets and the configured Pages base path."
  - "`bun run docs:build`, `bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @c4ffec5
- ledger: {"activeMs":158000,"agent":"gpt-5.6-luna","at":"2026-12-12T13:12:04.568Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-9cedc316-S1/build-the-public-documentation-and-connected","wallMs":764432}
- shipped-in: `0df7cf61e699`
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @c4ffec5
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @c4ffec5
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @c4ffec5
- review-log: approved by mai-code-2-flash — verified at 55a3306fd17a, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) Ran once; 10 passed, 0 failed, 92 assertions, including both locales, every route and base-path build. (2) docs:build built 6 routes; typecheck exited 0; validate: PASS. — Approved f-9cedc316 S1 at candidate 55a3306f; docs tests 10/10 and all three gates passed.

### S2 — Carry language, operation, example and theme between the guide and Preview
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `new:apps/docs/tests/playground.spec.ts`, `new:libs/capabilities/preview-link.model.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Use Preact for both static documentation and the local Preview app. Generate playground examples from the shared catalog. A local Preview link carries only catalog identifiers for locale, operation, SDK language, theme and example; validate them on both ends. Describe local runtime execution and prebuilt public examples in both locales.
- acceptance:
  - "`bun test apps/docs/tests/playground.spec.ts` proves generated code, links below the configured GitHub Pages base, locale/theme navigation and rejection of values outside the allowlist."
  - "`bun test apps/preview/tests/browser.spec.ts --timeout 120000` proves a supported link restores the operation, example, SDK language, locale and theme into local Preview after catalogue initialization."
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @1ca3daf
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1ca3daf
- ledger: {"activeMs":1905342,"agent":"gpt-5.6-luna","at":"2026-12-12T19:41:44.342Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-9cedc316-S2/build-the-public-documentation-and-connected","wallMs":7639342}
- shipped-in: `55a3306fd17a`
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @1ca3daf
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1ca3daf
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @1ca3daf
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1ca3daf
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @1ca3daf
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @1ca3daf
- review-log: approved by mai-code-2-flash — verified at 55a3306fd17a, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) Ran once; 5 passed, 0 failed, 235 assertions, including base /yampdf/ builds and catalog-only deep links. (2) Ran once with the validated documentation links pattern; 1 passed, 0 failed. — Approved f-9cedc316 S2 at candidate 55a3306f; playground 5/5 and documentation-link browser scenario passed.

### S3 — Certify the Pages build and document its activation
- **Status**: done
- **DependsOn**: [S1, S2]
- **Files**: `new:.github/workflows/docs.yml`, `new:apps/docs/README.md`, `README.md`
- **Gate**: type
- **Decisions**: Exercise the static project build and produce an inspectable Actions artifact. Record the repository owner activation step and keep it separate from registry or production publication. Link to the local documentation build until a real public URL is verified.
- acceptance:
  - "`bun run docs:build` and `bun run validate` prove a reproducible documented build, correct internal links and a valid workflow with no deploy invocation."
- ledger: {"activeMs":50548,"agent":"gpt-5.6-luna","at":"2026-12-12T19:46:47.548Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-9cedc316-S3/build-the-public-documentation-and-connected","wallMs":50548}
- shipped-in: `b392c740d048`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 1a41ea894173, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run docs:build exited 0 (Built 6 static docs routes); bun run validate exited 0 with validate: PASS; the docs workflow contains no deploy/pages deployment … — Approved f-9cedc316 S3 at candidate 1a41ea89; docs build and validate passed with no deploy invocation.

## acceptance

- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts` proves generated release status, both locales, published versus local targets and the configured Pages base path.
- `bun run docs:build`, `bun run typecheck` and `bun run validate` pass.
- `bun test apps/docs/tests/playground.spec.ts` proves generated code, links below the configured GitHub Pages base, locale/theme navigation and rejection of values outside the allowlist.
- `bun test apps/preview/tests/browser.spec.ts --timeout 120000` proves a supported link restores the operation, example, SDK language, locale and theme into local Preview after catalogue initialization.
- `bun run docs:build` and `bun run validate` prove a reproducible documented build, correct internal links and a valid workflow with no deploy invocation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T12:44:21.310Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-9cedc316-all/work"}
