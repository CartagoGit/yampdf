---
id: d-d5d27cd0
title: "Authorize certified same-repository Packagist alias indexing and guarded correction"
kind: docs
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T14:27:02.697Z
shipped-in:
  - "396e817fefd1"
---

# d-d5d27cd0 — Authorize certified same-repository Packagist alias indexing and guarded correction

## goal

Record the owner-authorized narrow Packagist indexing exception without granting unrelated registry or credential operations.

## why

The owner explicitly authorized corrected independent PHP publication through the same repository and automatic Packagist flow, real PHP and npm verification before Python publication, and reversible removal of wrong indexed project versions only after the corrected installation is verified.

## non-goals

- No credential disclosure, new account, new repository, historical Git tag rewrite, or generic authenticated registry permission.
- This policy-only slice performs no publication or deletion.

## slices

- global_gate: none

### S1 — Document the narrow Packagist authorization and retained safety conditions
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Allow only automatic Packagist repository indexing for yampdf/yampdf at a generated explicit PHP root version and bare numeric alias matching the canonical php/v component tag and exact certified main/project release commit. This does not grant permission to use credentials or invoke other authenticated Packagist writes without explicit owner authorization. The current separately authorized correction may use an existing configured owner API for reversible soft-deletion of previously observed wrong project-version listings only after real ordinary Composer installation of the corrected alias, actual PHP smoke, and existing npm consumer verification pass. Preserve immutable version reservations and all Git history; no hard deletion, credentials printing, setting/account changes or other registry scope. Keep Python publication behind actual PHP and npm acceptance. No tag or registry actions run in this policy slice.
- acceptance:
  - "Run `bun run validate` and verify the exception is limited to certified yampdf/yampdf indexing with explicit current-session prerequisites for any separately authorized soft-deletion."
- shipped-in: `396e817fefd1`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- follow-up: d-e25d1200
- review-log: requested_changes by gpt-5.6-luna — unmet: Run `bun run validate` and verify the exception is limited to certified yampdf/yampdf indexing with explicit current-session prerequisites for any separately authorized soft-deletion. => bun run validate exits 1 because sparse review worktree omits tools/scripts/docs/sdk-directory.script.ts; required validation is not reproducible in this unit

## acceptance

- Run `bun run validate` and verify the exception is limited to certified yampdf/yampdf indexing with explicit current-session prerequisites for any separately authorized soft-deletion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":96037,"agent":"gpt-6.2-sol","at":"2026-12-20T14:27:22.963Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/d-d5d27cd0-all/packagist-certified-indexing-authorization","wallMs":1114037}
