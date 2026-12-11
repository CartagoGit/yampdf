---
id: x-c8a90651
title: "Describe the verified SDK, bulk merge and signature surfaces in the README"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T08:19:37.220Z
---

# x-c8a90651 — Describe the verified SDK, bulk merge and signature surfaces in the README

## goal

The first README visit exposes all verified source SDKs and directs users to the appropriate merge and optional signing documentation.

## why

Go and .NET now run from the Linux x64 slim archive, ordered file-backed merge is available, and the optional native signature feature has experimental certification and approval evidence. The README still summarizes the earlier product surface.

## non-goals

- Keep the verified platform matrix and lifecycle authority in their existing documents. Keep publication gates and the public API unchanged.

## slices

- global_gate: none

### S1 — Update verified onboarding links and feature status
- **Status**: pending
- **Files**: `README.md`
- **Gate**: lint
- **Decisions**: Link to existing working SDK examples, use the canonical support matrix for platform claims, and link to the native signing feature for opt-in usage. Keep verified experimental results separate from stable support in the product language.
- acceptance:
  - "`bun run validate` passes."
  - "`git diff --check` passes and the new local links resolve to the documented SDK guides and native signature entrypoint."
- ledger: {"activeMs":51270,"agent":"gpt-6.2-sol","at":"2026-12-11T08:25:06.270Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c8a90651-S1/document-verified-sdk-and-signature-surfaces","wallMs":51270}
- shipped-in: `e2bbab1b59d1`

## acceptance

- `bun run validate` passes.
- `git diff --check` passes and the new local links resolve to the documented SDK guides and native signature entrypoint.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T08:19:40.891Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c8a90651-all/document-verified-sdk-and-signature-surfaces"}
