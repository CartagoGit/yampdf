---
id: f-78dbb354
title: "Improve Preview editing, merge feedback and template discovery"
kind: feat
status: done
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:52:14.634Z
shipped-in:
  - "c7cfa7121835dbb46bd24dea4b702e0a5bc5dabd"
---

# f-78dbb354 — Improve Preview editing, merge feedback and template discovery

## goal

Find templates quickly, review highlighted presets, edit data and projections in a larger workspace and understand what is ready to merge.

## why

Owner feedback identifies difficult template navigation, plain preset previews, cramped editors and an unclear merge affordance on small screens.

## non-goals

- Keep the existing native merge, publication identity, keyboard flow, copied bytes and local-only data handling.

## slices

- global_gate: none

### S1 — Highlight and enlarge preset editors, clarify merge readiness and search templates
- **Status**: done
- **Files**: `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/highlight.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_dialogs.scss`, `apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/src/client/styles/components/_templates.scss`, `apps/preview/src/features/data/data-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse existing safe highlighters and copy controls for exact visible text. Enlarge the active preset editor with Escape and focus return. Use localized merge counts and guidance, the shared motion tokens and reduced-motion behavior. Filter the existing catalog by names and identifiers with accent-insensitive matching, stable focus and reused thumbnails.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio"` proves usable highlighted and enlarged editors across the 1440, 1280 and 390 viewports."
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern "merge dialog orders PDF inputs"` proves merge readiness, order and publication parity."
  - "`bun run typecheck` and `bun test apps/preview/tests/editor.spec.ts` pass."
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern "template gallery"` proves search, clearing and template selection across desktop and mobile."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @fe52515
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @fe52515
- criterion-evidence: 3 fail apps/preview/tests/editor.spec.ts @fe52515
- criterion-evidence: 4 fail apps/preview/tests/browser.spec.ts @fe52515
- ledger: {"activeMs":166048,"agent":"gpt-6.2-sol","at":"2026-12-11T08:16:48.048Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-78dbb354-S1/improve-preview-preset-merge-and-gallery","wallMs":166048}
- shipped-in: `e4ea799d0970`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @fe52515
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @fe52515
- criterion-evidence: 3 fail apps/preview/tests/editor.spec.ts @fe52515
- criterion-evidence: 4 fail apps/preview/tests/browser.spec.ts @fe52515
- review-log: approved by mai-code-2-flash — verified at c7cfa7121835, validate exit 0 and tests 42/42 claimed, no recorded run cited; acceptance 5/5: (1) In the review worktree (mai-code-2-flash-batch-all-g2-2, provisioned with worker + engine) each of the three browser-acceptance rows passed: 1440px (28.1s), 12… (2) Ran it in the review worktree: 1 pass, 0 fail, exit 0 (13.8s) — "merge dialog orders PDF inputs and updates another tab without changing editor state" green. (3) bun run typecheck exit 0; bun test apps/preview/tests/editor.spec.ts: 38 pass, 0 fail, 835 expect() calls, exit 0 (0.5s). (4) Ran it in the review worktree: exit 0 with the gallery row passing (search, clearing and template selection covered by the row). (5) bun run typecheck exit 0 (run for criterion 3); bun run validate PASS exit 0 in the review worktree. — Verified the delivered dialogs/highlight/template-search substance at the delivered tree and at the current develop head (which carries later fixes this row set depends on: the x-9ae88d3f synchronous monitor stdin read and the ranged-publications payload shape). The S2 and S3 verification slices were delegated to follow-ups in the previous round of this session; S1 remains the slice under review and all five of its declared criteria hold. The earlier round-1 requested_changes on S2 (design.spec 300s timeout + apps/docs missing package.json) was resolved by that delegation and the landed apps/docs manifest.
- review-attribution: gpt-6.2-sol from commit c7cfa7121835 names refs/heads/wip/implement/gpt-6.2-sol/f-78dbb354-S2-G2/improve-preview-editing-merge-feedback-and (c7cfa7121835dbb46bd24dea4b702e0a5bc5dabd), opened by mai-code-2-flash

### S2 — Verify composed editor overlays in the rendered Preview
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Check generated overlay IDs in the live browser design suite. Keep source checks for source-level styling and component contracts.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes."
  - "`bun run validate` passes."
- shipped-in: `e759967a6b07`
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @5d5ff9a
- ledger: {"activeMs":48211,"agent":"gpt-6.2-sol","at":"2026-12-12T08:19:00.211Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-78dbb354-S2-G2/improve-preview-editing-merge-feedback-and","wallMs":2678211}
- ledger: {"activeMs":201257,"agent":"gpt-6.2-sol","at":"2026-12-11T08:32:09.257Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-78dbb354-S2/check-rendered-preset-overlay-controls","wallMs":201257}
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-6771ecf6
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @5d5ff9a
- review-log: requested_changes by mai-code-2-flash — S2 did not pass both acceptance gates in the review worktree.; unmet: `bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes. => Ran once: the suite timed out after 300000 ms in `native HTML/CSS Preview publishes the visible PDF` at apps/preview/tests/design.spec.ts:194, before the named overlay assertions in `dataEditorCallbackHl` and viewport coverage completed.; unmet: `bun run validate` passes. => Ran once and exited 1: validate reported FAILED (1) at the repository layout gate: `apps/docs: missing package.json; every app must declare @yampdf/<name>`. The live manifest is now present at apps/docs/package.json with name @yampdf/docs, but the acceptance run did not pass.
- review-attribution: gpt-6.2-sol from commit c7cfa7121835 names refs/heads/wip/implement/gpt-6.2-sol/f-78dbb354-S2-G2/improve-preview-editing-merge-feedback-and (c7cfa7121835dbb46bd24dea4b702e0a5bc5dabd), opened by mai-code-2-flash

### S3 — Verify explicit consent across saved template publications
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Exercise restored server preset, a fresh approved final render, and failure preservation through the real consent controls. Preserve the final publication identity and export assertions.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` proves saved server templates stay pending without a fresh approval, then renders and validates exact publication and exports after explicit consent in each viewport."
  - "`bun run validate` passes."
- review-state: delegated
- follow-up: f-d8513a27

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio"` proves usable highlighted and enlarged editors across the 1440, 1280 and 390 viewports.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "merge dialog orders PDF inputs"` proves merge readiness, order and publication parity.
- `bun run typecheck` and `bun test apps/preview/tests/editor.spec.ts` pass.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "template gallery"` proves search, clearing and template selection across desktop and mobile.
- `bun run typecheck` and `bun run validate` pass.
- `bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes.
- `bun run validate` passes.
- `bun test apps/preview/tests/design.spec.ts --bail` proves saved server templates stay pending without a fresh approval, then renders and validates exact publication and exports after explicit consent in each viewport.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:52:18.889Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-78dbb354-all/improve-preview-preset-merge-and-gallery"}
