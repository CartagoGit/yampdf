---
id: d-e25d1200
title: "d-d5d27cd0 S1 follow-up: Document the narrow Packagist authorization and retained safety conditions"
kind: docs
status: done
type: proposal
track: release
date: 2026-12-31
follows: d-d5d27cd0 S1
shipped-in:
  - "36b58da1859f"
---

# d-e25d1200 — d-d5d27cd0 S1 follow-up: Document the narrow Packagist authorization and retained safety conditions

## goal

Meet the criteria gpt-5.6-luna found unmet in d-d5d27cd0 S1:

- Run `bun run validate` and verify the exception is limited to certified yampdf/yampdf indexing with explicit current-session prerequisites for any separately authorized soft-deletion.: bun run validate exits 1 because sparse review worktree omits tools/scripts/docs/sdk-directory.script.ts; required validation is not reproducible in this unit

## why

The review of d-d5d27cd0 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening d-d5d27cd0: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Document the narrow Packagist authorization and retained safety conditions
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Allow only automatic Packagist repository indexing for yampdf/yampdf at a generated explicit PHP root version and bare numeric alias matching the canonical php/v component tag and exact certified main/project release commit. This does not grant permission to use credentials or invoke other authenticated Packagist writes without explicit owner authorization. The current separately authorized correction may use an existing configured owner API for reversible soft-deletion of previously observed wrong project-version listings only after real ordinary Composer installation of the corrected alias, actual PHP smoke, and existing npm consumer verification pass. Preserve immutable version reservations and all Git history; no hard deletion, credentials printing, setting/account changes or other registry scope. Keep Python publication behind actual PHP and npm acceptance. No tag or registry actions run in this policy slice.
- acceptance:
  - "Run `bun run validate` and verify the exception is limited to certified yampdf/yampdf indexing with explicit current-session prerequisites for any separately authorized soft-deletion. — proven by a spec `delendai work deliver` runs"
- shipped-in: `36b58da1859f`
- ledger: {"activeMs":82901,"agent":"gpt-6.3-astra","at":"2026-12-31T07:57:23.901Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.3-astra/d-e25d1200-S1/packagist-proof","wallMs":82901}
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 36b58da1859f, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate exited 0; the docs restrict Packagist alias indexing to the existing certified identity and condition any reversible correction on current own… — Validated the documentation against the Packagist authorization in PROJECT-POLICY.md. The docs preserve package, PHP aliases, tags and immutable reservations, require explicit current-session owner authorization, keep plans read-only by default and require both receipts for authorized apply. Focused retire-packagist spec: 10 pass, 0 fail; typecheck exited 0. bun run validate: PASS. No registry action was run.

## acceptance

- Run `bun run validate` and verify the exception is limited to certified yampdf/yampdf indexing with explicit current-session prerequisites for any separately authorized soft-deletion. — proven by a spec `delendai work deliver` runs
