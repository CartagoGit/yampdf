---
id: x-3f491aaa
title: "Keep staged SDK docs portable and supersede an untagged release safely"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:06:52.821Z
---

# x-3f491aaa — Keep staged SDK docs portable and supersede an untagged release safely

## goal

Make packaged guide links work away from the monorepo and mechanically replace an older untagged project draft when the certified source needs a newer version.

## why

Rust and Python package README files still contain repository-relative text links, and prepare currently rejects the recorded untagged 0.42.1 draft when the release plan emits 0.43.0. SDK guide and transport changes must reach the exact package releases with fresh evidence.

## non-goals

- Do not modify public tags or registry packages, rewrite published notes, weaken release certification or edit versions by hand.

## slices

- global_gate: none

### S1 — Link packaged docs to the canonical repository and document native CLI source usage
- **Status**: review
- **Files**: `product/yampdf/core/README.md`, `product/yampdf/bindings/python/README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run validate` and verify the external links and the native CLI help from its recorded binary test evidence."
- shipped-in: `a313bff1d2d6`
- ledger: {"activeMs":66833,"agent":"gpt-6.2-sol","at":"2026-12-27T14:10:11.833Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aaa-S1/portable-sdk-documentation","wallMs":66833}
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Allow explicit supersession only for a proven untagged project draft
- **Status**: review
- **Files**: `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts` to verify explicit supersession refuses published or mismatched drafts and preserves published notes."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --dry-run --supersede-untagged=0.42.1 --json` on the integrated candidate and verify the planned replacement, unchanged checkout and no registry write."
- shipped-in: `fd0d5d7ec33c`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @4c5f0ed
- ledger: {"activeMs":182000,"agent":"gpt-6.2-sol","at":"2026-12-27T14:12:14.997Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aaa-S2/supersede-untagged-release","wallMs":182000}

## acceptance

- Run `bun run validate` and verify the external links and the native CLI help from its recorded binary test evidence.
- Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts` to verify explicit supersession refuses published or mismatched drafts and preserves published notes.
- Run `bun tools/scripts/release/engine/prepare.script.ts --dry-run --supersede-untagged=0.42.1 --json` on the integrated candidate and verify the planned replacement, unchanged checkout and no registry write.
