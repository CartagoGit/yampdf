---
id: x-3af953e3
title: "Use the declared TypeScript manifest only when preparing its registry"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:05:45.722Z
shipped-in:
  - "40c892364ffd71d00eae963be032816ed2f24296"
---

# x-3af953e3 — Use the declared TypeScript manifest only when preparing its registry

## goal

Allow truly Preview-only registries to prepare and record their Git releases without carrying a synthetic TypeScript SDK.

## why

G01 in the December 12 audit had two causes. x-120ef7ee restored the green gate by copying the real platform catalog and providing the files the compatibility generator expected. The generator still applies npm-specific work unconditionally and hardcodes its manifest, so an actual Preview-only registry can still fail.

## non-goals

- Keep drift enforcement for the normal YamPdf registry including native npm packages.
- Do not touch published versions, Git tags or registries.

## slices

- global_gate: none

### S1 — Resolve native optional dependencies from the actual registered SDK
- **Status**: done
- **Files**: `tools/scripts/release/engine/compatibility.script.ts`, `tools/scripts/release/engine/native_dependencies.service.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`
- **Gate**: type
- **Decisions**: Read the manifest location from registry.components.ts and require a core ledger value when the native SDK is present. Skip native dependency work only when TypeScript is absent. Keep the synthetic Preview fixture without TypeScript and independently test a relocated TypeScript manifest plus drift detection.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ --timeout 60000` proves genuine Preview-only preparation and recording without a TypeScript file or published state, plus valid declared SDK dependency generation."
  - "`bun run validate` confirms native dependency drift remains enforced on the normal registry."
- ledger: {"activeMs":52747,"agent":"gpt-6.2-sol","at":"2026-12-12T01:09:15.747Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3af953e3-S1/prepare-a-preview-only-release","wallMs":52747}
- shipped-in: `bafb236eb611`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 40c892364ffd, validate exit 0 and tests 123/123 claimed, no recorded run cited; acceptance 2/2: (1) exact delivered source bafb236eb611 and merge 40c892364ffd71d00eae963be032816ed2f24296 have a 123/123 Release Engine suite receipt (590 assertions); Preview-on… (2) exact delivered validation log ends PASS, including compatibility manifest matches repository/no drift; exit 0. — Independent review passed at delivered merge 40c892364ffd71d00eae963be032816ed2f24296. Exact source, merged SHA, 123/123 tests and validate PASS receipts are recorded under .cache/yampdf/checkpoints/audit-2026-12-12/preview-only-*; later review suite also passed. No finish or publish performed.

## acceptance

- `bun test tools/scripts/release/engine/tests/ --timeout 60000` proves genuine Preview-only preparation and recording without a TypeScript file or published state, plus valid declared SDK dependency generation.
- `bun run validate` confirms native dependency drift remains enforced on the normal registry.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:05:51.268Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3af953e3-all/work"}
