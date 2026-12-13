---
id: f-900dd1f4
title: "Show verified example output inside the documentation playground"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T21:30:29.607Z
shipped-in:
  - "96d998dd1219890ee9e958d037c6233bdc603c8e"
---

# f-900dd1f4 — Show verified example output inside the documentation playground

## goal

Let readers see a generated result in the static playground before starting local Preview, while keeping operation, SDK language, example, theme and locale consistent across both surfaces.

## why

The Pages playground currently contains generated code and opens a loopback URL in a new tab. It shows no example output within the guide, despite the connected documentation proposal describing prebuilt public examples and the owner's request to see Preview from the documentation. Static Pages cannot execute native SDKs. An output artifact tied to the same catalog selection can demonstrate verified results where available and clearly identify the runtime that produced them.

## non-goals

- Deploying Pages, introducing a hosted native worker or accepting uploads from the documentation
- Rendering a PDF with the neutral worker while attributing it to a different SDK
- Adding a separate template, example or operation catalog
- Downloading a PDF or starting native Preview on page load

## slices

- global_gate: none

### S1 — Produce a bounded example artifact with exact runtime provenance
- **Status**: done
- **Files**: `new:tools/scripts/docs/playground-output.script.ts`, `new:tools/scripts/docs/playground-output.spec.ts`, `new:apps/docs/src/data/playground-output.service.ts`, `apps/docs/src/server/build.script.ts`, `.github/workflows/docs.yml`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: Canonical capability example coordinates identify each artifact. Generate a small reviewed set of PDF and report results through the declared SDK entrypoint in the existing toolbox with synthetic fixtures; store source revision, exact SDK/runtime identity and output and thumbnail hashes. Reject missing or mismatched manifest records. Keep the existing fast static documentation build usable with an explicit missing-artifact state, and certify representative artifacts separately at the exact workflow head before packaging a Pages build. Report unsupported example coordinates honestly.
- acceptance:
  - "`bun test tools/scripts/docs/playground-output.spec.ts --bail` proves catalog ID resolution, artifact path and size bounds, matching hashes, and refusal of stale or mismatched runtime provenance."
  - "`bun run toolbox run --offline bun tools/scripts/docs/playground-output.script.ts --verify` produces and verifies representative PDF and report examples offline using the selected SDK entrypoints and synthetic sources."
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @67fb0af
- ledger: {"activeMs":478460,"agent":"gpt-6.2-sol","at":"2026-12-12T21:48:02.460Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-900dd1f4-S1/show-verified-example-output-inside-the","wallMs":478460}
- shipped-in: `5f5404284380`
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @67fb0af
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @67fb0af
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @67fb0af
- review-log: approved by gpt-6-luna — verified at 96d998dd1219, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Ran in canonical G32 review worktree at the final integrated tree: 4 pass, 0 fail, 16 assertions. Covers all six catalog coordinates and rejects stale/substitu… (2) Hosted docs run 49030513884 succeeded at exact S1 shipped-in 5f540428438025379dbd206b2652626fee9f0624 and its logs show the exact offline command with --revisi… — S1 independently approved: exact S1 hosted docs workflow and six offline SDK outputs verified at 5f540428; focused output verifier passes 4/4 in the canonical review worktree and final combined tree passes bun run validate. S2 is excluded from this verdict because its implementation ledger lists gpt-6-luna as a subagent.

### S2 — Display the selected result and preserve the local Preview handoff
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: e2e
- **Decisions**: Render a localized output panel matching the existing selection, with a lazy bounded first-page thumbnail and an explicit open or download link for an available PDF. Render verified report output as text. Use shared theme tokens and keep the existing allowlisted local Preview link. Switching examples updates output, provenance, code and local link together; missing artifacts retain the selection and explain how to run it locally.
- acceptance:
  - "`bun test apps/docs/tests/playground.spec.ts --bail` proves both locales and a Pages base path update example output, code and local handoff for the same coordinates, including an explicit missing-result state."
  - "`bun run validate` passes, and a recorded desktop and mobile browser check proves keyboard navigation, theme persistence, no page overflow and no PDF request before an open or download action."
- shipped-in: `f7db80921ed7`
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @40c8b02
- ledger: {"activeMs":713000,"agent":"gpt-6.2-sol","at":"2026-12-12T21:57:08.488Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-900dd1f4-S2/show-verified-example-output-inside-the","wallMs":713000}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @40c8b02
- review-log: approved by mai-code-2 — verified at 96d998dd1219, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) 4/4 tests passed with 163 assertions: both locales, generated catalog-valid links, local Preview handoff, selected result/source/report mapping and missing-res… (2) validate PASS. CDP checks at 1440x900 EN and 390x844 ES passed: no document overflow, Tab reached a visible button/control, dark theme persisted after reload, … — Verified S2 at candidate 96d998dd. The playground spec passed 4/4 (163 assertions), covering both locales, generated examples/deep links and local Preview handoff. bun run typecheck and validate pass. CDP desktop 1440x900 and mobile Spanish 390x844 checks passed: document scroll width stayed 1425/375 vs viewports, theme dark persisted after reload, Tab reached a visible button/control, and zero PDF resources/network requests occurred before open/download actions.

## acceptance

- `bun test tools/scripts/docs/playground-output.spec.ts --bail` proves catalog ID resolution, artifact path and size bounds, matching hashes, and refusal of stale or mismatched runtime provenance.
- `bun run toolbox run --offline bun tools/scripts/docs/playground-output.script.ts --verify` produces and verifies representative PDF and report examples offline using the selected SDK entrypoints and synthetic sources.
- `bun test apps/docs/tests/playground.spec.ts --bail` proves both locales and a Pages base path update example output, code and local handoff for the same coordinates, including an explicit missing-result state.
- `bun run validate` passes, and a recorded desktop and mobile browser check proves keyboard navigation, theme persistence, no page overflow and no PDF request before an open or download action.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T21:30:36.089Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-900dd1f4-all/work"}
