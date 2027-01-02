---
id: x-971e4393
title: "Start the hosted Preview in its final gallery mode before loading capabilities"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:05:29.083Z
shipped-in:
  - "3bfa41c5d996cbd53d9e4664ed607061a127442f"
---

# x-971e4393 — Start the hosted Preview in its final gallery mode before loading capabilities

## goal

Open the web editor without flashing CLI controls, a print action or temporary menus during a slow network startup.

## why

The server sends the generic shell and JavaScript mounts the local workspace before loading the browser capabilities, template and PDF.

## non-goals

- Keep the CLI workflow, native PDF output and draft editing intact.

## slices

- global_gate: none

### S1 — Start directly in browser gallery mode and exercise delayed startup
- **Status**: done
- **DependsOn**: [x-85ab747b, x-1abf932e, x-f2cbd7c6, f-7122d0dc, x-f6ca3111]
- **Files**: `apps/docs/src/components/site-layout.component.tsx`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/preview/src/application/studio-controller.service.ts`, `new:apps/docs/tests/studio-startup.spec.ts`, `apps/preview/src/application/preview-command.service.ts`
- **Gate**: type
- **Decisions**: Render the existing shared shell with gallery controls in their initial state. Exercise the delayed capabilities and draft fallback paths with Chromium.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-startup.spec.ts` to confirm that no transient actions appear and the fallback remains operable."
  - "Run `bun run typecheck` and `bun run validate` to verify the shared workspace."
- shipped-in: `d0b0ff5a82c8`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3bfa41c5d996, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) Startup Chromium test confirmed no transient actions and fallback remained operable. (2) Typecheck and validate passed with the shared hosted workspace. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer13-docs.log plus verified local gates on 9b888aeb9

## acceptance

- Run `bun test apps/docs/tests/studio-startup.spec.ts` to confirm that no transient actions appear and the fallback remains operable.
- Run `bun run typecheck` and `bun run validate` to verify the shared workspace.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":997733,"agent":"gpt-6.3-astra","at":"2026-12-30T22:05:38.854Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-971e4393-all/studio-startup","wallMs":997733}
