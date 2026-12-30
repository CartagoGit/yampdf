---
id: x-22e12aab
title: "Copy individual SDK commands and usage examples from installation guides"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T09:14:16.614Z
---

# x-22e12aab — Copy individual SDK commands and usage examples from installation guides

## goal

Copy exactly one command per package manager or one SDK usage example with localized feedback.

## why

The installation guide requires manual selection and groups four alternative installers into one code block.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Reuse clipboard feedback and separate package managers
- **Status**: pending
- **DependsOn**: [x-1c02b638]
- **Files**: `apps/docs/src/components/install-guides.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Keep rendered code as the source, retain no-script access and prevent stale clipboard responses.
- acceptance:
  - "Run `bun test apps/docs/tests/distribution.spec.ts` and verify desktop and phone navigation in all apps."

## acceptance

- Run `bun test apps/docs/tests/distribution.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T09:14:25.019Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-22e12aab-all/copy-sdk-examples"}
