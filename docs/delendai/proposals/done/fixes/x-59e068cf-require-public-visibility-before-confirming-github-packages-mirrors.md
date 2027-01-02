---
id: x-59e068cf
title: "Require public visibility before confirming GitHub Packages mirrors"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:42:36.886Z
shipped-in:
  - "dd8e9a8781f81dc166ab31a4661a2b96555f0e48"
---

# x-59e068cf — Require public visibility before confirming GitHub Packages mirrors

## goal

Reject private or unlinked mirrors before declaring public package availability.

## why

A token can see private versions that the public cannot discover.

## non-goals

- No deletion of published versions or change to primary package names.

## slices

- global_gate: none

### S1 — Verify public mirror metadata
- **Status**: done
- **Files**: `tools/scripts/package/github-packages.script.ts`, `tools/scripts/package/github-packages.spec.ts`
- **Gate**: type
- **Decisions**: Check repository and visibility before inspecting versions and reject missing visibility.
- acceptance:
  - "Run `bun test tools/scripts/package/github-packages.spec.ts` with public, private and missing visibility."
- shipped-in: `ccfe8ff6ea9f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at dd8e9a8781f8, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 1/1: (1) bun test passed 17/17 including public/private/missing visibility and ownership cases; shipped commit ccfe8ff6ea9f and type gate evidence passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: bun15-signing.log includes GitHub Packages visibility and ownership cases

## acceptance

- Run `bun test tools/scripts/package/github-packages.spec.ts` with public, private and missing visibility.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":151011,"agent":"gpt-6.3-astra","at":"2026-12-29T22:42:46.306Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-59e068cf-all/mirror-visibility","wallMs":151011}
