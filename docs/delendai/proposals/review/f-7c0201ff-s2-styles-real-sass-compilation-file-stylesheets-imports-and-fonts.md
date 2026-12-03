---
id: f-7c0201ff
title: "S2 styles: real Sass compilation, file stylesheets, imports and fonts"
kind: feat
status: review
type: proposal
track: s2
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T03:54:39.863Z
last-transition-id: b3a52a7d-14e2-4724-9fd4-e71be71e41f9
last-correlation-id: b3a52a7d-14e2-4724-9fd4-e71be71e41f9
last-transition-from: in-progress
last-transition-at: 2026-12-03T04:04:07.592Z
---

# f-7c0201ff — S2 styles: real Sass compilation, file stylesheets, imports and fonts

## goal

Execute roadmap S2 in the provisional core: compile scss/sass through real Dart Sass (toolbox), support file-based stylesheets with explicit baseDir and ordered multiple sheets, resolve @import/use relative to the source file, and load local fonts deterministically — all proven by fixtures and diagnostics, never interpreting CSS by hand.

## why

The S1 planner rejects scss/sass with UNSUPPORTED_CAPABILITY and only executes inline css. Roadmap S2 requires Sass, multiple styles, imports, fonts/assets and pagination fixtures passing with correct source paths and diagnostics. The spike already proved the Dart Sass path; the core must integrate it with the contract's style rules (content xor file, ordered sheets, baseDir).

## non-goals

- No Less/Stylus plugins (later, registered plugin contract)
- No remote font/asset fetching (security policy: local roots only)
- No Rust core yet
- No publishing

## slices

- global_gate: none

### S1 — Styles compiler module (Dart Sass via toolbox) + planner integration
- **Status**: review
- **Files**: `new:core/styles/compiler.ts`, `new:core/styles/compiler.spec.ts`, `core/planner/planner.ts`, `core/contract/index.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/styles` exits 0 compiling scss with imports and rejecting bad input with COMPILE_FAILED"
- review-state: in_review
- review-implementer: qwen-4-max
- shipped-in: `134440b31837`

### S2 — File styles, fonts and pagination fixtures end-to-end
- **Status**: review
- **Files**: `new:core/planner/styles.spec.ts`, `new:fixtures/styles/label.scss`, `new:fixtures/styles/_vars.scss`, `new:fixtures/styles/fonts.css`, `core/README.md`, `docs/planning/S1-RESULTS.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/planner` exits 0 including scss-file renders with imports and local fonts verified dimensionally"
- review-state: in_review
- review-implementer: qwen-4-max
- shipped-in: `134440b31837`

## acceptance

- `bun test core/styles` exits 0 compiling scss with imports and rejecting bad input with COMPILE_FAILED
- `bun test core/planner` exits 0 including scss-file renders with imports and local fonts verified dimensionally
