---
id: f-b6e5133e
title: "Link certified Maven, NuGet and RubyGems artifacts to the GitHub Packages sidebar"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:01:14.403Z
---

# f-b6e5133e — Link certified Maven, NuGet and RubyGems artifacts to the GitHub Packages sidebar

## goal

Mirror independently certified public artifacts in supported GitHub registries without changing consumer coordinates or publishing unrelated versions.

## why

The owner requested repository-linked GitHub Packages. External publications alone never appear there. This activates the GitHub Packages part of f-536afda6 for compatible archives.

## non-goals

- No npm scope rename, primary registry changes, production deployment, paid storage or custom tokens.

## slices

- global_gate: none

### S1 — Verify archived bytes and publish only approved release receipts with Actions
- **Status**: review
- **Files**: `new:.github/workflows/github-packages.yml`, `new:tools/scripts/package/github-packages.script.ts`, `new:tools/scripts/package/github-packages.spec.ts`, `docs/packaging.md`
- **Gate**: type
- **Decisions**: Use the protected default branch and exact annotated project and component tags on main. Read the certified ledger, verify immutable public archives, publish with ephemeral GitHub credentials, and check matching repository association and versions. Leave incompatible registries linked in the SDK directory.
- acceptance:
  - "Run `bun test tools/scripts/package/github-packages.spec.ts` and verify downloaded packages before publication."
- shipped-in: `d86381b5dc59`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/package/github-packages.spec.ts` and verify downloaded packages before publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":318000,"agent":"gpt-6.3-astra","at":"2026-12-29T21:01:26.046Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-b6e5133e-all/github-packages","wallMs":318000}
