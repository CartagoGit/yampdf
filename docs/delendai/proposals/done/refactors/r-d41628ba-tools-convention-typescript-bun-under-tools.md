---
id: r-d41628ba
title: "Tools convention: TypeScript + Bun under tools/"
kind: refactor
status: done
type: proposal
track: foundation
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T02:34:09.305Z
last-transition-id: 28239bc7-5a0b-401e-8cec-be7b0edcd92d
last-correlation-id: 28239bc7-5a0b-401e-8cec-be7b0edcd92d
last-transition-from: review
last-transition-at: 2026-12-03T03:14:13.704Z
shipped-in:
  - "12fcbbc2864c"
---

# r-d41628ba — Tools convention: TypeScript + Bun under tools/

## goal

Migrate every shell/JS tool to the owner's convention: tools/scripts/{purpose}/{name}.script.ts written in TypeScript and run with Bun; other tool kinds live in tools/{kind}/{name}.{type}.ts. Record the convention as a binding repo rule and keep the validate gate green through the migration.

## why

The owner works with Bun and TypeScript and ordered this layout for all project tools (non-TS only by necessity, e.g. PHP/Python consumption smokes). Current scripts/*.sh and spike/*.mjs violate the convention; package.json gates and CI must follow the new paths.

## non-goals

- No product feature changes; behavior of each tool stays identical
- PHP and Python smokes stay in their languages (necessity exception, documented)
- No new dependencies beyond Bun built-ins and @types/bun + typescript for typechecking

## slices

- global_gate: none

### S1 — Binding tools convention in policy and bootstrap
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `docs/delendai/AGENT-BOOTSTRAP.md`, `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with the tools convention stated in policy"
- shipped-in: `e02df51286cf`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 12fcbbc2864c, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran bun run validate in its worktree: PASS with 'tools convention stated in policy' and 'tools convention layout' ok; PROJECT-POLICY §3.1 present — Independent APPROVE S1

### S2 — Migrate scripts and spike tools to tools/scripts/**/*.script.ts (Bun)
- **Status**: done
- **Files**: `new:tools/scripts/validate/validate.script.ts`, `new:tools/scripts/toolbox/toolbox.script.ts`, `new:tools/scripts/toolbox/sass-docker.script.ts`, `new:tools/scripts/engine/fetch-engine.script.ts`, `new:tools/scripts/release/release.script.ts`, `new:tools/scripts/spike/render-session.script.ts`, `new:tools/scripts/spike/render.script.ts`, `new:tools/scripts/spike/verify-pdf.script.ts`, `new:tools/scripts/spike/bench.script.ts`, `new:tools/scripts/spike/merge.script.ts`, `new:tools/scripts/spike/worker.script.ts`, `new:tools/scripts/spike/smoke-js.script.ts`, `new:tools/scripts/spike/smoke-php.php`, `new:tools/scripts/spike/smoke-python.py`, `new:tools/scripts/spike/fixtures/label.html`, `new:tools/scripts/spike/fixtures/label.scss`, `new:tools/scripts/spike/fixtures/invoice.html`, `new:tools/scripts/spike/README.md`, `new:tsconfig.json`, `new:bunfig.toml`, `package.json`, `.github/workflows/validate.yml`, `del:scripts/validate.mjs`, `del:scripts/toolbox.sh`, `del:scripts/sass-docker.sh`, `del:scripts/fetch-engine.sh`, `del:scripts/release.sh`, `del:spike/render-session.mjs`, `del:spike/render.mjs`, `del:spike/verify-pdf.mjs`, `del:spike/bench.mjs`, `del:spike/merge.mjs`, `del:spike/worker.mjs`, `del:spike/smoke-js.mjs`, `del:spike/smoke-php.php`, `del:spike/smoke-python.py`, `del:spike/fixtures/label.html`, `del:spike/fixtures/label.scss`, `del:spike/fixtures/invoice.html`, `del:spike/README.md`, `README.md`, `docs/planning/S0-RESULTS.md`, `docs/adr/ADR-S0-001-engine-and-transport.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 after the migration and `bun tools/scripts/spike/render.script.ts` produces a dimensionally verified PDF"
- shipped-in: `e02df51286cf`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 12fcbbc2864c, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer executed both: validate PASS; render exit 0; verify-pdf label 100x50 pass true; merge 6 pages pass; smokes 4 runtimes verified — Independent APPROVE S2: TS migration empirically exercised

## acceptance

- `bun run validate` exits 0 with the tools convention stated in policy
- `bun run validate` exits 0 after the migration and `bun tools/scripts/spike/render.script.ts` produces a dimensionally verified PDF
