---
id: x-747dc92f
title: "Make the shared Preact header work in the Docs CLI build"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:50:07.526Z
shipped-in:
  - "abd4e004a20a"
---

# x-747dc92f — Make the shared Preact header work in the Docs CLI build

## goal

Fix the public static Docs build when it compiles the shared app shell with classic Preact JSX, and guard that exact CLI path against regression while keeping Preview's automatic JSX build working.

## why

Hosted Docs run 49299215741 on a750aa477 failed at bun run docs:build with ReferenceError: h is not defined in libs/app-shell/app-header.component.tsx. The same command reproduces locally with DOCS_BASE=/yampdf/ bun run docs:build, while tests that import buildDocs from the root workspace pass. apps/docs/tsconfig.json selects classic JSX with jsxFactory h; the shared app-shell component does not bind h. Preview uses the root automatic Preact JSX runtime, so the shared fix must preserve both compilation paths.

## non-goals

- Do not change the root or Docs JSX configuration globally.
- Do not change site behavior, CSS, content, package release, or deployment configuration.
- Do not deploy Docs or publish packages.

## slices

- global_gate: none

### S1 — Bind Preact JSX in the shared header and test the public Docs CLI
- **Status**: done
- **Files**: `libs/app-shell/app-header.component.tsx`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Bind the classic JSX factory h explicitly in the shared Preact header using a file-local approach that works when compiled by the Docs classic JSX configuration and remains valid under Preview's automatic Preact JSX configuration. Add regression coverage that invokes the same public Docs CLI command used by CI, with DOCS_BASE=/yampdf/ and a clean output state. Keep repository-wide JSX settings unchanged.
- acceptance:
  - "`bun run docs:build` with DOCS_BASE=/yampdf/ exits zero and produces the static site without a runtime JSX factory error."
  - "`bun test apps/docs/tests/site-build.spec.ts --bail` invokes the public `bun run docs:build` command with the `/yampdf/` base path and verifies the generated shared header and navigation; it also passes the existing direct buildDocs checks."
  - "`bun run typecheck` and `bun run validate` pass, and the Preview browser suite exercising the shared header passes."
- ledger: {"activeMs":60523,"agent":"gpt-6-luna","at":"2026-12-14T13:56:24.523Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-747dc92f-S1/docs-cli-preact-h","wallMs":60523}
- shipped-in: `abd4e004a20a`
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @ca4e159
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @ca4e159
- review-log: approved by deepseek-v4.1-flash — verified at abd4e004a20a, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 3/3: (1) ran `DOCS_BASE=/yampdf/ bun run docs:build` once: exit 0, "Built 24 static routes at .../apps/docs/dist with base /yampdf/", no ReferenceError; commit abd4e004… (2) ran once: exit 0, 5 pass / 0 fail; the new case "public Docs CLI builds the shared Preact header with its configured base path" spawns `bun run docs:build` wit… (3) `bun run typecheck` exit 0 (tsc --noEmit, no diagnostics); `bun run validate` exit 0 ending in "validate: PASS"; `bun test apps/preview/tests/browser.spec.ts` … — Gate is type; every command ran once. The two skips in browser.spec.ts are pre-existing opt-in cases, not failures.

## acceptance

- `bun run docs:build` with DOCS_BASE=/yampdf/ exits zero and produces the static site without a runtime JSX factory error.
- `bun test apps/docs/tests/site-build.spec.ts --bail` invokes the public `bun run docs:build` command with the `/yampdf/` base path and verifies the generated shared header and navigation; it also passes the existing direct buildDocs checks.
- `bun run typecheck` and `bun run validate` pass, and the Preview browser suite exercising the shared header passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T13:50:12.779Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-747dc92f-all-G2/work"}
