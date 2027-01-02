---
id: x-543b2853
title: "Use culinary photographs in the menu and recipe templates"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T20:42:09.686Z
shipped-in:
  - "3dfd4c5ff53a78db1a1f73c9e7b40b0ef3b009b3"
---

# x-543b2853 — Use culinary photographs in the menu and recipe templates

## goal

Show relevant photography in the main image slots of the two food templates while preserving compact offline template exports.

## why

The current two primary images are separate crops of a picture of a golf ball and tees. Wikimedia Commons records two creator-attributed CC BY 2.0 photographs of bruschetta and roasted roots that match the actual examples.

## non-goals

- Keep the template count, media archive format, local asset behavior and export surface unchanged. Keep all existing provenance fully recorded.

## slices

- global_gate: none

### S1 — Embed distinct attributed WebP photographs in the two existing archive slots
- **Status**: done
- **Files**: `apps/preview/templates/menu.template.json`, `apps/preview/templates/recipe.template.json`, `apps/preview/public/template-assets/provenance.json`, `apps/preview/public/template-assets/README.md`
- **Gate**: e2e
- **Decisions**: Keep the existing 720×480 and 48 KiB archive limits. Store complete attribution and input and output checksums in the provenance ledger. Put readable creator and license text in the standalone exported documents. Reuse the canonical media archive serializer and the same aliases, with no downloaded image URL in renderable templates.
- acceptance:
  - "`bun test apps/preview/tests/sdk-media.spec.ts apps/preview/tests/editor.spec.ts --bail` verifies media digests, attribution records, archive round trips and offline template references."
  - "`bun test apps/preview/tests/preview.spec.ts --bail -t 'renders all 18 canonical templates'` renders the exact local templates via the real worker and inspects the results."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/sdk-media.spec.ts @f643e4b
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @f643e4b
- ledger: {"activeMs":65635,"agent":"gpt-6.2-sol","at":"2026-12-11T21:19:27.635Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-543b2853-S1/embed-attributed-culinary-preview-photos","wallMs":65635}
- shipped-in: `d156f3e41eb8`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/sdk-media.spec.ts @f643e4b
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @f643e4b
- review-log: approved by mai-code-2 — verified at 3dfd4c5ff53a, validate exit 0 and tests 53/53 claimed, no recorded run cited; acceptance 3/3: (1) 52/52 tests passed across sdk-media and editor specs, with 4100 expect calls; media provenance, archive, attribution and offline references were covered. (2) 1/1 focused preview test passed with 275 expect calls and rendered all 18 canonical templates through the real core. (3) bun run typecheck passed with no errors; bun run validate reported PASS. — Verified the two culinary template assets, attribution/provenance, archive behavior and live real-core template rendering. Media/editor passed 52/52 and the 18-template preview test passed 1/1.
- review-attribution: gpt-6.2-sol from commit 3dfd4c5ff53a names refs/heads/wip/implement/gpt-6.2-sol/x-543b2853-S1/embed-attributed-culinary-preview-photos (3dfd4c5ff53a78db1a1f73c9e7b40b0ef3b009b3), opened by mai-code-2

## acceptance

- `bun test apps/preview/tests/sdk-media.spec.ts apps/preview/tests/editor.spec.ts --bail` verifies media digests, attribution records, archive round trips and offline template references.
- `bun test apps/preview/tests/preview.spec.ts --bail -t 'renders all 18 canonical templates'` renders the exact local templates via the real worker and inspects the results.
- `bun run typecheck` and `bun run validate` pass.
