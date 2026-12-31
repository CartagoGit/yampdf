---
id: x-e3125ebb
title: "Prepare the owner-held output path for the certified Ruby consumer"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:39:02.775Z
shipped-in:
  - "9aab37cd644fef9eeb4946475b6cef5512989488"
---

# x-e3125ebb — Prepare the owner-held output path for the certified Ruby consumer

## goal

Run the hosted Ruby managed proof after building the gem in a separate certified checkout.

## why

The preceding build now writes checkpoints into the detached source. The managed proof runs from the workflow checkout and requires its own existing owner-held checkpoint path.

## non-goals

- No registry or package changes, no relaxation of the proof output guard.

## slices

- global_gate: none

### S1 — Create the managed proof directory in the workflow checkout
- **Status**: done
- **DependsOn**: [x-7dcfe62b]
- **Files**: `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Create the expected output parent before invoking the managed proof and leave the guard intact.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts` and `bun run validate`."
  - "Run `gh workflow run publish-rubygems.yml --ref develop -f worker_tag=v0.45.0 -f component_tag=ruby/v0.1.0 -f promotion=90` and verify the hosted proof and candidate admission."
- shipped-in: `9aab37cd644f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 9aab37cd644f, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 2/2: (1) Registry candidate and admission tests and validate passed. (2) Confirmed 9aab37cd644f ancestor of rehearsal 52211344714. Job 161455762343 used v0.45.0, ruby/v0.1.0 and promotion 90. Both local and hosted admission verified… — Reviewed the shipped change and current CI workflow. 15 Ruby tests passed, exact historical rehearsal and registry admission verified independently without registry writes.

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts` and `bun run validate`.
- Run `gh workflow run publish-rubygems.yml --ref develop -f worker_tag=v0.45.0 -f component_tag=ruby/v0.1.0 -f promotion=90` and verify the hosted proof and candidate admission.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":73276,"agent":"gpt-6.2-sol","at":"2026-12-28T02:39:10.724Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-e3125ebb-all/certified-ruby-proof-directory","wallMs":73276}
