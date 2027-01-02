---
id: x-018b01e4
title: "Verify public registry links in the bilingual Docs build"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:21:45.424Z
---

# x-018b01e4 — Verify public registry links in the bilingual Docs build

## goal

Restore hosted Docs certification and verify that publicly admitted packages link their exact installation while unavailable packages stay explicit.

## why

GitHub run 52121600087 reported that the configured-only assertion rejects the valid versioned Go public registry link.

## non-goals

- No change to the publication ledger, supported package identities or rendered production HTML.

## slices

- global_gate: none

### S1 — Cover linked and planned registry display in both locales
- **Status**: review
- **DependsOn**: [x-ce7234a7]
- **Files**: `apps/docs/tests/site-build.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/site-build.spec.ts` and verify exact registry links and install commands for published packages in both locales."
  - "Run `bun run validate`."
- shipped-in: `5b3f80110563`
- ledger: {"activeMs":55968,"agent":"gpt-6.2-sol","at":"2026-12-27T14:24:17.968Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-018b01e4-S1/docs-registry-link-assertions","wallMs":55968}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/docs/tests/site-build.spec.ts @4fe0d65

## acceptance

- Run `bun test apps/docs/tests/site-build.spec.ts` and verify exact registry links and install commands for published packages in both locales.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T14:21:51.999Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-018b01e4-all/work"}
