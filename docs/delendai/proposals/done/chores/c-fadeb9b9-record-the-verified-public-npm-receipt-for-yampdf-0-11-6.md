---
id: c-fadeb9b9
title: "Record the verified public npm receipt for YamPdf 0.11.6"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.22
createdAt: 2026-12-14T09:41:34.359Z
shipped-in:
  - "cf5b0651cb83"
---

# c-fadeb9b9 — Record the verified public npm receipt for YamPdf 0.11.6

## goal

Record the verified public 0.11.6 npm package, exact Git release, successful trusted publisher run, matching immutable tarball and observed lifecycle tags.

## why

YamPdf v0.23.0 is tagged at main d3f1a691 and PR #50 dispatched the approved OIDC workflow 49253948496. After publication and artifact verification, commit that evidence in the shared distribution ledger without replacing the prior 0.11.5 receipt.

## non-goals

- Publish, re-publish, retag or deprecate npm packages from this unit.
- Change Git tags, project stage or versions outside the verified registry projection.

## slices

- global_gate: none

### S1 — Record public npm 0.11.6 and retain immutable publication history
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Require the live public registry to match the successful OIDC workflow and attached release tarball, then run the Release Engine record-npm command. Preserve the prior immutable receipt and separate mutable tag observations from historical evidence.
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.23.0 ts/v0.11.6 49253948496 1` verifies the exact OIDC receipt and writes npm 0.11.6 evidence. Repeating leaves identical checked-in bytes."
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` verifies immutable versions, lifecycle priority and the shared Docs projection."
  - "`bun run validate` passes and the owned unit is integrated through certified DelendAI delivery."
- shipped-in: `cf5b0651cb83`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at cf5b0651cb83, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 3/3: (1) Ran the exact named command TWICE in G59 at shipped-in: both runs exit0 with "Verified the existing npm receipt for ts/v0.11.6" (the script re-verified run4925… (2) Ran the exact named command in G59 at shipped-in:21 pass /0 fail, exit0 (146 expect() calls) across both files — immutable-version rejection, lifecycle priorit… (3) bun run validate PASS exit0 in G59 at shipped-in cf5b0651cb83. The second half — integration through certified DelendAI delivery — is the `review finish` publi… — Gate type satisfied: the OIDC-receipt verification plus byte-idempotent evidence write (run twice),21/21 spec green, validate PASS. Candidate cf5b0651cb83 verified ancestor of G59 HEAD; unit clean before the runs (the npm0.11.6 evidence was already delivered inside the candidate commit, so the script only re-verified — exactly the repeat case the criterion names).

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.23.0 ts/v0.11.6 49253948496 1` verifies the exact OIDC receipt and writes npm 0.11.6 evidence. Repeating leaves identical checked-in bytes.
- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` verifies immutable versions, lifecycle priority and the shared Docs projection.
- `bun run validate` passes and the owned unit is integrated through certified DelendAI delivery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T09:41:38.329Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-fadeb9b9-all-G2/record-npm-0-11-6"}
