---
id: f-4d0519d1
title: "Rehearse the Ruby gem from an exact certified release tag"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:25:13.046Z
---

# f-4d0519d1 — Rehearse the Ruby gem from an exact certified release tag

## goal

Produce a private Ruby gem, release provenance and isolated PDF proof bound to the exact certified Ruby source.

## why

The existing Ruby rehearsal proves the build on a branch checkout. First publication requires a candidate from the exact promoted component tag with its own immutable archive and proof.

## non-goals

- No registry writes, publishing credentials, authorization changes, or public Ruby installation claims.

## slices

- global_gate: none

### S1 — Verify and qualify an exact tagged Ruby candidate on the read-only workflow
- **Status**: review
- **Files**: `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/registry-candidate-provenance.script.ts`, `tools/scripts/package/ruby-registry-candidate.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse the existing promotion verifier and separately prepared Ruby gem. Accept both tag and promotion together. Keep the existing branch rehearsal and write no registry data.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts` and `bun run validate`."
  - "Run `bun tools/scripts/package/registry-candidate-provenance.script.ts ruby ruby/v0.1.0 90` against the real certified tag and stage the same gem in the protected read-only workflow."
- shipped-in: `322371b45883`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts` and `bun run validate`.
- Run `bun tools/scripts/package/registry-candidate-provenance.script.ts ruby ruby/v0.1.0 90` against the real certified tag and stage the same gem in the protected read-only workflow.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":90117,"agent":"gpt-6.2-sol","at":"2026-12-28T02:25:18.883Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-4d0519d1-all/certified-ruby-candidate","wallMs":90117}
