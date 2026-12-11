---
id: x-fd5d11f2
title: "Certify the current Preview export and copy controls"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T01:08:42.785Z
---

# x-fd5d11f2 — Certify the current Preview export and copy controls

## goal

Align reader and design QA with acknowledged exports and shared copy controls, and make the browser readiness probe use the loaded target.

## why

Hosted v0.8.0 certification at 2927fba rejected two legacy static assertions. Open and Download now receive links only after an acknowledged final. The copy-control header uses a BEM element rather than the old broad descendant selector. The design harness also discarded CDP errors and reused the pre-navigation socket; its recorded local startup timeout was recovered by rerunning both browser scenarios.

## non-goals

- Keep the Preview server PDF route and projection resource limits unchanged.
- No registry publication or deployment.

## slices

- global_gate: none

### S1 — Assert acknowledged export and BEM copy behavior in the complete Preview suite
- **Status**: pending
- **Files**: `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Assert disabled export controls carry no initial href and retain their useful attributes. Assert the exact direct-child label styling under the header element. Connect browser readiness to the loaded page and reject CDP errors, keeping the real Chromium scenarios and core runtime quotas.
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts apps/preview/tests/preview.spec.ts --bail` proves both updated contracts and all existing reader/static scenarios."
  - "`bun test apps/preview/tests/design.spec.ts --bail --timeout 120000` proves the loaded page readiness and control behavior at all three viewports."
  - "`bun run test:preview` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @c29ad4e
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @c29ad4e
- ledger: {"activeMs":41310,"agent":"gpt-6.2-sol","at":"2026-12-11T01:21:51.310Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-fd5d11f2-S1/preview-release-assertions","wallMs":41310}
- shipped-in: `f4a012cb965e`

## acceptance

- `bun test apps/preview/tests/reader.spec.ts apps/preview/tests/preview.spec.ts --bail` proves both updated contracts and all existing reader/static scenarios.
- `bun test apps/preview/tests/design.spec.ts --bail --timeout 120000` proves the loaded page readiness and control behavior at all three viewports.
- `bun run test:preview` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T01:08:46.021Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-fd5d11f2-all/work"}
