---
id: x-7e8504bb
title: "Keep localized SDK documentation tests truthful across verified registry publications"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T19:36:26.422Z
shipped-in:
  - "dc5a1ff1ad3654dfebbf47b305b7930e545a5565"
---

# x-7e8504bb — Keep localized SDK documentation tests truthful across verified registry publications

## goal

Remove stale unpublished-package assumptions from documentation regression tests while retaining fail-closed checks for unverified setup instructions.

## why

Hosted docs runs50670072658 and50669707892 fail because localized PHP setup correctly contains composer require for the verified 0.13.1 release, but playground.spec.ts unconditionally forbids it. Current npm is also verified 0.16.1 and Python publication is upcoming, so live-ledger assertions must follow admitted channel evidence rather than freeze registry absence.

## non-goals

- No production UI or recipe-generation change, no publication receipt/ledger/version changes, and no registry writes.
- No wholesale test removal or weakening: published exact commands/locale/version/link must be asserted, and source/archive/local instructions must not invent registry commands.
- Preview/download tests already deriving evidence or using explicit synthetic unpublished fixtures remain intact unless an actual stale assertion is found.

## slices

- global_gate: none

### S1 — Assert admitted setup channels and exercise full bilingual Docs generation
- **Status**: done
- **Files**: `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Replace unconditional no-composer/no-pip assumptions in live generated recipe assertions with exact admitted-channel command checks and wrong-registry exclusions. Keep nonpublished negative controls and bilingual source/archive cases; add published npm/PHP setup fixture coverage so a legitimate publication cannot recreate the regression. Remove the live-ledger Python-never-published assumption from distribution tests and derive admitted identities without hardcoding current package versions; fixed negative fixture tests remain meaningful. Audit Preview/browser/download test assumptions read-only and run relevant existing tests rather than editing already data-driven assertions. Run entire Docs suite, not only distribution.spec, then inspect actual generated EN/ES playground/distribution/download HTML for current PHP/npm commands and independent versions. Hold all source delivery until the parent grants its canonical slot.
- acceptance:
  - "Run `bun run --cwd apps/docs test`; all documentation tests including generated sites and browser recipe switching pass."
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` and relevant already data-driven Preview browser setup assertion if practical; no production package calls or registry writes."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`; inspect generated EN/ES HTML for correct current verified PHP/npm versions/commands and no false unverified install claims."
- shipped-in: `4e44e77b6d55`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at dc5a1ff1ad36, validate exit 0 and tests 131/131 claimed, no recorded run cited; acceptance 3/3: (1) bun run --cwd apps/docs test passed 88 tests. The one optional WASM case also passed with YAMPDF_BROWSER_WASM enabled in the full 111-test suite on identical a… (2) The requested downloads CLI and SDK truth tests passed all 41 cases. The focused documentation handoff browser test passed and restored the SDK, locale and the… (3) Typecheck, validate and git diff --check passed. English and Spanish distribution HTML each contained the exact Composer yampdf/yampdf:0.17.1 and npm yampdf@0.… — Reviewed 4e44e77b6d55 delivered at dc5a1ff1a. Checked verified, source and unavailable channels without registry writes.

## acceptance

- Run `bun run --cwd apps/docs test`; all documentation tests including generated sites and browser recipe switching pass.
- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` and relevant already data-driven Preview browser setup assertion if practical; no production package calls or registry writes.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`; inspect generated EN/ES HTML for correct current verified PHP/npm versions/commands and no false unverified install claims.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":577192,"agent":"gpt-6.1-sol","at":"2026-12-20T19:36:39.496Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-7e8504bb-all-G11/docs-verified-publication-tests","wallMs":577192}
