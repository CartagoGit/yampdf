# f00001 A2 — Mapping onto the canonical delendai layout (advisory)

Executed explicitly by this project's agents on 2026-12-03 (init never converts in place).

| Foreign / existing surface | Canonical target | Action taken |
|---|---|---|
| Product planning specs (`docs/planning/`) | stays `docs/planning/` (product source of truth, not proposals) | none — referenced by proposals; English filenames applied by c-248b1419 follow-up |
| Spanish planning originals | `docs/planning/es/` (translation exception) | moved by c-248b1419 S2 |
| Work proposals | `docs/delendai/proposals/<status>/<kind>s/<id>-<slug>.md` | already canonical; folder layout reconciled by delendai (feats/, chores/) |
| Bundled skills | `docs/delendai/skills/<skill>/SKILL.md` + `manifest.json` | already migrated by init (S3 verified complete: 9/9 present) |
| MCP tool namespaces | `delendai_<plugin>_<tool>` | host-enforced at boot; nothing to rename (S4 plan output = inventory) |
| Agent rules (AGENTS/CLAUDE/copilot-instructions) | `docs/delendai/AGENT-BOOTSTRAP.md` canonical; the three files become thin pointers preserving `<!-- delendai:begin/end -->` blocks | executed in S5 |
| Operational policy | `docs/delendai/PROJECT-POLICY.md` | already canonical (f-632ed379); bootstrap references it, never duplicates it |

## Id space

Ids are allocated by delendai as the next free key in `docs/delendai/proposals/` (`f00001` legacy numbered; newer proposals use generated keys like `f-632ed379`). No hardcoded ids; no collision risk with the planning docs because they are not proposals.

## Status folders

`ready → in-progress → review → done` (plus `paused`, `blocked`, `retired`). Transitions only via delendai tools with reasons and evidence; the slice-completeness gate checks declared files exist (use `new:` for creations and `del:` for removals).