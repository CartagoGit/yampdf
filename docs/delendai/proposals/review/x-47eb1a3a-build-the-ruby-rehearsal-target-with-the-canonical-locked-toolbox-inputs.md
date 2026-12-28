---
id: x-47eb1a3a
title: "Build the Ruby rehearsal target with the canonical locked toolbox inputs"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:45:17.051Z
---

# x-47eb1a3a — Build the Ruby rehearsal target with the canonical locked toolbox inputs

## goal

Fix the hosted Ruby rehearsal Docker build so it uses the pinned Sass and Java build inputs automatically.

## why

GitHub run 52204006527 attempted to fetch an empty Sass version because the workflow bypassed the canonical toolbox builder when selecting the Ruby target.

## non-goals

- Do not enable registry writes or change toolbox pins, runtime dependencies or the qualification image contents.

## slices

- global_gate: none

### S1 — Use the same toolbox build command for the Ruby target
- **Status**: review
- **Files**: `tools/scripts/toolbox/toolbox.script.ts`, `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Allow the single Ruby qualification target in the existing toolbox command with its existing image tag. Reuse its canonical Sass and Java pin arguments. Keep the default toolbox build behavior.
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun run toolbox build --target=ruby-qualification` and require that the existing pinned image target builds successfully."
- shipped-in: `c9f95908059d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun run toolbox build --target=ruby-qualification` and require that the existing pinned image target builds successfully.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":110394,"agent":"gpt-6.2-sol","at":"2026-12-28T01:45:25.288Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-47eb1a3a-all/canonical-ruby-toolbox-build","wallMs":110394}
