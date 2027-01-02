---
id: c-d70eadb7
title: "Record the verified npm 0.16.1 publication and durable public consumer evidence"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T19:28:10.919Z
shipped-in:
  - "659dbfea5ec52159d7524f70465853f396b401de"
---

# c-d70eadb7 — Record the verified npm 0.16.1 publication and durable public consumer evidence

## goal

Mechanically record the actual successful protected npm publication for the certified0.38.0 release and retain independently measured public default-render evidence without altering PHP or historical facts.

## why

Workflow50663690281 attempt1 published yampdf0.16.1 at exact mainfeec4a1eaaaf559400cea4782e4422b7b7a8d599; both public latest/prealpha and actual durable default cold/warm proof now pass, while the repository still points at npm0.15.1.

## non-goals

- No publication, dist-tag mutation, Git tag mutation or other registry write.
- No PHP0.13.1 receipt/qualification/history or13 Packagist reservations change.
- No fabricated archive/proof digest or manual component version change; keep unique metadata G3 held.

## slices

- global_gate: none

### S1 — Use existing exact workflow recorder and document distinct empirical public proof
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-0.16.1-publication.md`
- **Gate**: type
- **Decisions**: Run the existing record-npm command for exact projectv0.38.0, componentts/v0.16.1, run50663690281 attempt1 inside this isolated held unit. Existing recorder verifies annotated same-commit main tags, protected successful publisher/attachment jobs, exact candidateZIP and checksums/provenance, certified archive receipt and actual public tarball bytes/integrity plus lifecycle tags. Independently confirm both current latest and prealpha equal0.16.1 and archived GitHub TypeScript release asset digest matches the actual recorded tarball SHA. Preserve all prior npm receipt versions and PHP/public inventory facts. The current record schema has no consumer-proof admission option, so do not mutate its trusted format or inject arbitrary evidence; keep actual durable public default proof separately and document its exact protocol/source/fileSHA and physical cold/warm qpdf/A5/text/version/engine/worker/cleanup results. Consumer proof file is immutable and must retain SHA0c118210885679e599910afbc866c5e976bd0210a9e991d7c8da4b17ca0dcced. Commit and officially deliver, then verify owned integrated refs/worktree retired.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.38.0 ts/v0.16.1 50663690281 1`; exact successful workflow and real public archive admission must pass."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail`, `bun run typecheck`, `bun run validate` and `git diff --check`; retain fail-closed recorder behavior."
  - "Run `git diff -- releases/state.json` and assert prior npm versions, PHP receipt/qualification/history/reservations and Git release unchanged; document actual public latest/prealpha and exact release asset/archive digest separately from durable consumer receipt SHA."
- shipped-in: `d272cbd56a08`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 659dbfea5ec5, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 3/3: (1) OIDC workflow 50663690281 attempt 1 at commit feec4a1eaaaf559400cea4782e4422b7b7a8d599 published yampdf 0.16.1 and public tarball SHA256 is 83394d9ea131ec6b6b6… (2) The record-npm bail tests, typecheck, validate and git diff check passed while prior npm and unrelated receipt data remained unchanged (3) Public latest and prealpha were 0.16.1 and durable consumer receipt SHA256 0c118210885679e599910afbc866c5e976bd0210a9e991d7c8da4b17ca0dcced documented cold and… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.38.0 ts/v0.16.1 50663690281 1`; exact successful workflow and real public archive admission must pass.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail`, `bun run typecheck`, `bun run validate` and `git diff --check`; retain fail-closed recorder behavior.
- Run `git diff -- releases/state.json` and assert prior npm versions, PHP receipt/qualification/history/reservations and Git release unchanged; document actual public latest/prealpha and exact release asset/archive digest separately from durable consumer receipt SHA.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":239110,"agent":"gpt-6.1-sol","at":"2026-12-20T19:28:20.448Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/c-d70eadb7-all-G10/record-public-npm-0-16-1","wallMs":239110}
