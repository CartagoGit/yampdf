---
id: c-248b1419
title: "English-only project language rule, planning translation and cache hygiene"
kind: chore
status: in-progress
type: proposal
track: foundation
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T00:47:07.784Z
last-transition-id: 9084b167-6ebe-42cc-aeac-bd1ab5c96810
last-correlation-id: 9084b167-6ebe-42cc-aeac-bd1ab5c96810
last-transition-from: ready
last-transition-at: 2026-12-03T00:58:27.646Z
---

# c-248b1419 — English-only project language rule, planning translation and cache hygiene

## goal

Make English the mandatory language for every repo artifact (docs, proposals, policies, agent rules, code, commits) with translations as the only exception, translate the existing Spanish project documents to English (keeping Spanish originals only as locale translations where they serve i18n), and stop tracking .cache runtime artifacts that were committed before .gitignore existed.

## why

The owner ordered that everything in the project be written in English (translations excepted) as a binding rule for every agent, and reported that git still detects cache files although .cache is gitignored: those files were committed before the ignore existed, so they must be untracked. Planning docs are currently Spanish-only, which contradicts the new rule.

## non-goals

- No product requirements changes; docs/planning content is translated, not rewritten in scope
- No deletion of planning information; Spanish planning originals move to docs/planning/es/ as translations
- No touching the neighboring api-source-tanit project
- No license decision

## slices

- global_gate: none

### S1 — English-only binding rule in policy, agent files and README
- **Status**: pending
- **Files**: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `docs/delendai/PROJECT-POLICY.md`, `README.md`, `scripts/validate.mjs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with English-only rule present in policy and agent files"

### S2 — Translate planning docs to English, Spanish originals as locale copies
- **Status**: pending
- **Files**: `docs/planning/PLAN.md`, `docs/planning/ROADMAP.md`, `docs/planning/RISK-ADR.md`, `docs/planning/01-producto.md`, `docs/planning/02-arquitectura.md`, `docs/planning/03-api-contrato.md`, `docs/planning/04-integraciones.md`, `docs/planning/05-runtime-seguridad.md`, `docs/planning/06-calidad-ci.md`, `docs/planning/07-preview.md`, `docs/planning/08-fuentes.md`, `docs/planning/PROMPT-AGENTE.md`, `new:docs/planning/es/.gitkeep`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 checking English planning docs exist"

### S3 — Untrack committed .cache runtime artifacts
- **Status**: pending
- **Files**: `.gitignore`, `.cache/delendai/proposals/index.json`, `.cache/delendai/state/proposals.sqlite`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`git ls-files .cache` prints nothing after the slice commit"

## acceptance

- `bun run validate` exits 0 with English-only rule present in policy and agent files
- `bun run validate` exits 0 checking English planning docs exist
- `git ls-files .cache` prints nothing after the slice commit
