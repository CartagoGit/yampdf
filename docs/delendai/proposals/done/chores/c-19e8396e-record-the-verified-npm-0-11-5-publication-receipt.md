---
id: c-19e8396e
title: "Record the verified npm 0.11.5 publication receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T04:25:57.479Z
shipped-in:
  - "7bd4ca3bef5a"
---

# c-19e8396e — Record the verified npm 0.11.5 publication receipt

## goal

Record the exact public yampdf 0.11.5 registry evidence in the existing release ledger so both Docs locales show the verified default install.

## why

Protected OIDC workflow 49210195256 succeeded at the exact v0.22.0 main merge. A fresh default npm install selected 0.11.5, matched the certified candidate SRI and verified its registry signature and attestation. The TypeScript GitHub Release has the same archive with its checksum. The current ledger still records npm 0.11.4.

## non-goals

- Publishing, changing dist-tags, deploying Pages or modifying any other registry entry.

## slices

- global_gate: none

### S1 — Record the exact public npm receipt and validate its Docs projection
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Invoke the existing public receipt recorder in the owned unit. Preserve the Git release and all other registry fields. Repeat byte-idempotently and validate both Docs locales.
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.22.0 ts/v0.11.5 49210195256 1` records the exact public npm receipt and a second run is byte-identical."
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves both locales read the recorded publication evidence."
  - "`bun run validate` succeeds on the recorded ledger."
- shipped-in: `7bd4ca3bef5a`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 7bd4ca3bef5a, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 3/3: (1) record-npm for v0.22.0 ts/v0.11.5 run 49210195256 attempt 1 verified the existing receipt; repeated invocation produced identical SHA-256 ee4d306da483672b80a92… (2) bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail passed 10 tests, 0 failures and built both en and es routes (3) bun run validate exited 0 with validate: PASS on the recorded ledger — Independent review in worktree gpt-5.6-luna-batch-all-g26. releases/state.json preserves lastRelease v0.22.0 revision 8d46f9ab64a19f29fb4889c9d61b401c3a111e91 and records public npm yampdf 0.11.5 with run 49210195256, PR 49, tag ts/v0.11.5, tarball metadata and integrity. No local changes remained after tests.

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.22.0 ts/v0.11.5 49210195256 1` records the exact public npm receipt and a second run is byte-identical.
- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves both locales read the recorded publication evidence.
- `bun run validate` succeeds on the recorded ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T04:26:02.705Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-19e8396e-all-G2/work"}
