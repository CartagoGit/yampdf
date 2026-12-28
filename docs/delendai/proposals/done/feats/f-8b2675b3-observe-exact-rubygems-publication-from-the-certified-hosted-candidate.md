---
id: f-8b2675b3
title: "Observe exact RubyGems publication from the certified hosted candidate"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T03:27:46.814Z
shipped-in:
  - "33a18a2ca7c2f93df6e64dde71f878955066a49d"
---

# f-8b2675b3 — Observe exact RubyGems publication from the certified hosted candidate

## goal

Prepare an idempotent public RubyGems observation that distinguishes absence, propagation and matching published bytes.

## why

A protected first publisher must check the ordinary public metadata and archive before using credentials. A missing version response alone cannot establish that no immutable gem exists.

## non-goals

- No registry writes, authentication exchange, authorization changes, or changes to the exact 0.48.0 release candidate.

## slices

- global_gate: none

### S1 — Compare RubyGems public metadata and bytes against the exact hosted candidate
- **Status**: done
- **Files**: `tools/scripts/package/ruby-default-proof.script.ts`, `tools/scripts/package/ruby-default-proof.spec.ts`, `tools/scripts/package/ruby-hosted-admission.script.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse the existing public metadata validation and hosted candidate admission. Require independent definitive responses for registry metadata and archive, bound reads to the admitted size, and surface partial propagation without assuming an upload is safe.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-default-proof.spec.ts tools/scripts/package/ruby-hosted-admission.spec.ts` with matching, absent, malformed, missing or conflicting public evidence."
  - "Run `bun tools/scripts/package/ruby-hosted-admission.script.ts --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1 --observe-public` and `bun run validate`."
- shipped-in: `33a18a2ca7c2`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 33a18a2ca7c2, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Exact command passed 5 tests and 93 assertions. Coverage rejects missing/mismatched metadata or archive bytes and treats 404/403 combinations as missing or unc… (2) Exact read-only hosted observation verified private artifact 18014819871, then returned publicObservation status unconfirmed (archive HTTP 403, metadata HTTP 4… — Independent review found no blocking defect. Public status becomes verified only when both ordinary metadata and immutable downloaded bytes match; conflicting bytes fail closed, and missing/forbidden responses remain unconfirmed. No registry writes occurred.

## acceptance

- Run `bun test tools/scripts/package/ruby-default-proof.spec.ts tools/scripts/package/ruby-hosted-admission.spec.ts` with matching, absent, malformed, missing or conflicting public evidence.
- Run `bun tools/scripts/package/ruby-hosted-admission.script.ts --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1 --observe-public` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":434000,"agent":"gpt-6.2-sol","at":"2026-12-28T03:27:54.082Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-8b2675b3-all/observe-exact-public-ruby-gem","wallMs":434000}
