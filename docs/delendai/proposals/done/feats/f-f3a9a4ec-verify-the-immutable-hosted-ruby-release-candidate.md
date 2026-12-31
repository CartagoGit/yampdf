---
id: f-f3a9a4ec
title: "Verify the immutable hosted Ruby release candidate"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:52:38.959Z
shipped-in:
  - "9d8ab9119a55f0cd282cd474a44e95d73f94e404"
---

# f-f3a9a4ec — Verify the immutable hosted Ruby release candidate

## goal

Admit the exact gem bytes from a successful canonical GitHub run and attempt without publishing it.

## why

A detached release workflow must trust an immutable GitHub artifact and reproduce the certified bundle checks before using its gem.

## non-goals

- No registry writes, authentication exchange, authorization changes or public package claims.

## slices

- global_gate: none

### S1 — Bind the hosted Ruby bundle to its release and exact GitHub artifact
- **Status**: done
- **Files**: `tools/scripts/release/engine/registry-workflow-artifact.service.ts`, `tools/scripts/package/ruby-registry-admission.script.ts`, `new:tools/scripts/package/ruby-hosted-admission.script.ts`, `new:tools/scripts/package/ruby-hosted-admission.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Use canonical GitHub Actions run metadata and the provider ZIP digest. Reuse local Ruby promotion and bundle admission before trusting the staged artifact. Keep the candidate private and verify the hosted admission report independently.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-hosted-admission.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts` with failed or mismatched runs, foreign artifacts and changed ZIP digests."
  - "Run `bun tools/scripts/package/ruby-hosted-admission.script.ts --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1` and `bun run validate`."
- shipped-in: `9d8ab9119a55`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 9d8ab9119a55, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 2/2: (1) All 15 Ruby tests passed including hosted run mismatch, archive inventory and tampering cases. (2) Reran ruby-hosted-admission.script.ts for ruby/v0.1.0 PR 90 run 52211344714 attempt 1 and validate. ZIP 18014819871 authenticated with SHA256 e13a4a8f1b6928c7c… — Reviewed the shipped change and current CI workflow. 15 Ruby tests passed, exact historical rehearsal and registry admission verified independently without registry writes.

## acceptance

- Run `bun test tools/scripts/package/ruby-hosted-admission.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts` with failed or mismatched runs, foreign artifacts and changed ZIP digests.
- Run `bun tools/scripts/package/ruby-hosted-admission.script.ts --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":151000,"agent":"gpt-6.2-sol","at":"2026-12-28T02:52:44.652Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-f3a9a4ec-all/verify-hosted-ruby-artifact","wallMs":151000}
