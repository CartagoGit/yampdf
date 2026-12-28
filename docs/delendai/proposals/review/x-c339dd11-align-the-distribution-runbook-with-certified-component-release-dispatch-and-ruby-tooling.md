---
id: x-c339dd11
title: "Align the distribution runbook with certified component release dispatch and Ruby tooling"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:55:43.604Z
---

# x-c339dd11 — Align the distribution runbook with certified component release dispatch and Ruby tooling

## goal

Keep the public runbook accurate about when publication runs and how to rehearse Ruby locally.

## why

The planning overview still describes all publishing as manual and the Ruby guide bypasses toolbox pin arguments, which caused the hosted build to fail.

## non-goals

- No change to registry authorization, release triggers, or public package state.

## slices

- global_gate: none

### S1 — Use the existing release and Ruby qualification paths in documentation
- **Status**: review
- **Files**: `docs/distribution.md`, `docs/planning/ROADMAP.md`
- **Gate**: none
- **Decisions**: Link the planning overview to binding release policy and use the exact same toolbox build entry point as the hosted Ruby rehearsal.
- acceptance:
  - "Run `bun run validate`."
  - "Run `bun run toolbox build --target=ruby-qualification` with the canonical Ruby qualification target."
- shipped-in: `74c02276f326`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate`.
- Run `bun run toolbox build --target=ruby-qualification` with the canonical Ruby qualification target.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":81000,"agent":"gpt-6.2-sol","at":"2026-12-28T01:55:49.565Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-c339dd11-all/distribution-runbook-parity","wallMs":81000}
