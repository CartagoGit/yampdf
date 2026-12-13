# f00001 A1 — Inventory of the project surface (read-only)

Verified on 2026-12-03 at develop head (post c-248b1419/f-632ed379). This inventory touches nothing; it records what exists so the mapping (S2) and consolidation (S5) can be executed explicitly.

## Proposals / records

| Surface | Location | Convention | Status |
|---|---|---|---|
| Canonical delendai proposals | `docs/delendai/proposals/{ready,in-progress,review,done,paused,blocked,retired}/` | `<kind><id>-<kebab-title>.md` with `id/kind/status` frontmatter | In use: `f00001` (ready), `f-632ed379` + `c-248b1419` (done) |
| Proposal ledger | `docs/delendai/proposal-ledger/` | per-proposal generation records written by delendai | Runtime-managed, do not hand-edit |
| Planning specs (product, not work proposals) | `docs/planning/*.md` + `support-matrix.json` | English canonical names (`01-product.md` … `08-sources.md`, `PLAN.md`, `ROADMAP.md`, `RISK-ADR.md`, `AGENT-PROMPT.md`) | Authoritative product source; NOT a parallel proposal system |
| Spanish translations | `docs/planning/es/` | original Spanish copies, translation exception per PROJECT-POLICY §0 | Kept as locale copies only |

**Finding:** no foreign proposal convention exists. `docs/planning/` is product specification, not a work-proposal system; it stays as-is and is referenced by proposals, never migrated into the proposals folder.

## Skills

| Surface | Location | Count | Notes |
|---|---|---|---|
| Canonical bundled skills | `docs/delendai/skills/` | 9 + `manifest.json` | Already migrated by `delendai init` (conventional-commits-and-release, error-collection, failure-modes, operator, plugin-authoring, shell-fallback, shell-status, token-budget-discipline, token-budget-playbook) |
| Project-owned skills | — | 0 | None detected |
| Host editor skills | (host machine, outside repo) | n/a | Not repo surface; untouched |

## Tools / MCP

| Surface | Location | Namespace | Notes |
|---|---|---|---|
| delendai MCP server (VS Code) | `.vscode/mcp.json` | server `DelendAI:yampdf`, tools exposed as `delendai_<plugin>_<tool>` | Prefix-per-plugin enforced by host at boot |
| delendai MCP server (Claude/other) | `.mcp.json` | same server name/args | Consistent with `.vscode/mcp.json` |
| Foreign MCP servers | — | 0 | None registered |

**Finding:** no namespace collisions; S4 is plan-output only (this document + mapping), no runtime rename needed.

## Agent guidance

| File | Role today | Drift risk |
|---|---|---|
| `AGENTS.md` | full rules + binding-obligations summary | duplicated summary |
| `CLAUDE.md` | full rules + shorter summary | duplicated, slightly different wording |
| `.github/copilot-instructions.md` | full rules + bullet summary | duplicated, third wording |
| `docs/delendai/PROJECT-POLICY.md` | operational source of truth (language, branches, releases, Docker, UX, method, gates) | canonical |
| `docs/delendai/host-hints/agent-instructions.generated.md` | generated pointer to live server catalog | runtime-managed |

**Finding:** three hand-maintained copies of the same rules drift. S5 consolidates them into `docs/delendai/AGENT-BOOTSTRAP.md` with thin pointers, preserving the delendai auto-generated blocks verbatim.

## Gates

`package.json` declares `validate`, `prove`, `typecheck`, `test` (documents-stage gate `scripts/validate.mjs`); `delendai.config.json` declares `validationMatrix.scopes.full = bun run validate`. `delendai validate` journals evidence to `.cache/delendai/results/logs/validate.jsonl`.