---
id: c-12c0d620
title: "Reconcile and record the certified YamPdf 0.28.0 Git release"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T02:36:22.715Z
shipped-in:
  - "714b766caca0"
---

# c-12c0d620 — Reconcile and record the certified YamPdf 0.28.0 Git release

## goal

Record the already promoted YamPdf v0.28.0 main release in develop state without changing the certified public npm receipt.

## why

Promotion #55 published annotated v0.28.0 at the exact main merge, while develop still records v0.27.0 as lastRelease. The release ledger must be reconciled through the Release Engine in an isolated certified unit.

## non-goals

- Do not push main to develop directly.
- Do not publish npm or GitHub releases.
- Do not modify files outside releases/state.json.

## slices

- global_gate: none

### S1 — Record exact public v0.28.0 release receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`git merge-base --is-ancestor 1558e3c4dba6b48499dc6f990ea398b9db82a376 HEAD` proves the annotated v0.28.0 main merge is present in the isolated reconciliation tree."
  - "`bun tools/scripts/release/record-release.script.ts --help` or the repository-declared Release Engine recorder, run twice, leaves releases/state.json byte-identical and preserves published.ts 0.11.9."
  - "`bun run typecheck` and `bun run validate` exit 0 with only releases/state.json changed."
- ledger: {"activeMs":483268,"agent":"gpt-5.6-luna","at":"2026-12-15T02:42:10.268Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/c-12c0d620-S1/record-0-28-0-release","wallMs":483268}
- shipped-in: `714b766caca0`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 714b766caca0, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Ran exact git merge-base in G128 before candidate checks:exit0 (promoted main merge is ancestor of G128 HEAD). (2) Candidate714 has no record-release script, so used the repository-declared prepare recorder twice. At detached candidate714, md5 of releases/state.json was6719… (3) At candidate714, bun run typecheck exit0 and bun run validate PASS exit0. The candidate commit diff is only releases/state.json (24 lines 12+/12-); prepare lef… — Gate none/type acceptance fully verified at candidate714b766caca0. Candidate is state-only and the npm0.11.9 receipt remains intact.

## acceptance

- `git merge-base --is-ancestor 1558e3c4dba6b48499dc6f990ea398b9db82a376 HEAD` proves the annotated v0.28.0 main merge is present in the isolated reconciliation tree.
- `bun tools/scripts/release/record-release.script.ts --help` or the repository-declared Release Engine recorder, run twice, leaves releases/state.json byte-identical and preserves published.ts 0.11.9.
- `bun run typecheck` and `bun run validate` exit 0 with only releases/state.json changed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-15T02:36:27.393Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/c-12c0d620-all/work"}
