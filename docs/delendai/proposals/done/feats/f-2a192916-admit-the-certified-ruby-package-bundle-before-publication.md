---
id: f-2a192916
title: "Admit the certified Ruby package bundle before publication"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:32:38.276Z
shipped-in:
  - "19c0e21d82190c6a056047cbf933650916b61cb0"
---

# f-2a192916 — Admit the certified Ruby package bundle before publication

## goal

Validate the exact Ruby gem, release provenance, dependency inventory and isolated consumer proof using a single read-only admission command.

## why

A later protected publisher needs one reusable boundary for the immutable artifact and its qualification so mixed or substituted receipts cannot authorize a different gem.

## non-goals

- No registry writes, authentication exchange, authorization changes, or public Ruby installation claims.

## slices

- global_gate: none

### S1 — Verify Ruby archive identities and managed consumer scope before retaining the certified bundle
- **Status**: done
- **Files**: `new:tools/scripts/package/ruby-registry-admission.script.ts`, `new:tools/scripts/package/ruby-registry-admission.spec.ts`, `.github/workflows/publish-rubygems.yml`
- **Gate**: type
- **Decisions**: Reuse the exact release promotion verifier and cross-check measured evidence with the digests of the candidate, provenance and inventory. Keep validation read-only and use it only in the certified workflow lane.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts` with altered gems, inventory, release identities and consumer proof."
  - "Run `bun run validate` and `bun tools/scripts/package/ruby-registry-admission.script.ts` for an exact locally qualified candidate."
- shipped-in: `19c0e21d8219`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 19c0e21d8219, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 2/2: (1) Ruby registry and hosted suites passed, including altered gems, inventory, release identity and consumer proof. (2) validate passed. Locally reran ruby-registry-admission.script.ts on the extracted verified artifact 18014819871. Its 13312-byte gem matched hosted admission SH… — Reviewed the shipped change and current CI workflow. 15 Ruby tests passed, exact historical rehearsal and registry admission verified independently without registry writes.

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts` with altered gems, inventory, release identities and consumer proof.
- Run `bun run validate` and `bun tools/scripts/package/ruby-registry-admission.script.ts` for an exact locally qualified candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":144181,"agent":"gpt-6.2-sol","at":"2026-12-28T02:32:43.819Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-2a192916-all/admit-ruby-release-bundle","wallMs":144181}
