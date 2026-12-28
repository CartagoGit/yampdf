---
id: x-6da26f49
title: "Resolve private Ruby rehearsal identity from the admitted package source"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T03:04:13.620Z
shipped-in:
  - "565d3fd130cfc1f4099c441194b80f6ed755700b"
---

# x-6da26f49 — Resolve private Ruby rehearsal identity from the admitted package source

## goal

Preserve verification of already qualified Ruby gems when the current publisher catalog changes.

## why

The Ruby admission currently imports a mutable staged descriptor and stops loading when a Ruby publisher is added. A future authorized writer must still verify the private receipt from its original tagged source.

## non-goals

- No registry writes, credentials, publication authority, or changes to the current release candidate.

## slices

- global_gate: none

### S1 — Use the source catalog for exact read-only Ruby receipt verification
- **Status**: done
- **Files**: `tools/scripts/package/ruby-registry-candidate.script.ts`, `tools/scripts/package/ruby-registry-admission.script.ts`, `tools/scripts/package/ruby-registry-admission.spec.ts`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Project stable, read-only Ruby rehearsal identity from the source catalog, independently of authorization in the current workflow. Reuse the same projection in preparation and admission.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts tools/scripts/package/ruby-hosted-admission.spec.ts` with staged and configured catalog metadata."
  - "Run `bun tools/scripts/package/ruby-hosted-admission.script.ts --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1` and `bun run validate`."
- shipped-in: `565d3fd130cf`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 565d3fd130cf, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 2/2: (1) Exact command passed 13 tests and 79 assertions. Coverage includes staged/configured publisher selection, writer-authority projection, source descriptor mismat… (2) Exact hosted admission succeeded: tag ruby/v0.1.0, PR 90, source commit 8024d9e695b02b48be229be98fc05bcc8e4b5be9, certified candidate d417febcdf7110bbf45596745… — Independent review found no blocking defect. The admitted private receipt identity is projected from the exact provenance source catalog, current workflow publisher configuration cannot grant registry-write authority, and the hosted admission remains read-only. No public visibility is claimed.

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts tools/scripts/package/ruby-hosted-admission.spec.ts` with staged and configured catalog metadata.
- Run `bun tools/scripts/package/ruby-hosted-admission.script.ts --tag=ruby/v0.1.0 --promotion=90 --run=52211344714 --attempt=1` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":110000,"agent":"gpt-6.2-sol","at":"2026-12-28T03:04:21.274Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-6da26f49-all/pin-ruby-rehearsal-identity","wallMs":1772000}
