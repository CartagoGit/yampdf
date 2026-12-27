---
id: c-54982913
title: "Prepare the YamPdf 0.46.0 pre-alpha candidate with tagged PDFs and the resume gallery"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:02:49.361Z
---

# c-54982913 — Prepare the YamPdf 0.46.0 pre-alpha candidate with tagged PDFs and the resume gallery

## goal

Freeze and certify the next pre-alpha release after Preview lifecycle and tagged-render regressions pass.

## why

The tagged HTML rendering contract and Preview work deliver searchable PDF resumes, preserve viewer continuity and clean owned test workspaces. The release must carry exact component versions and verifiable consumer coverage.

## non-goals

- No PyPI, crates.io, Packagist, Go, Maven Central, RubyGems or NuGet publication.
- No production deployment or lifecycle transition.

## slices

- global_gate: none

### S1 — Prepare and certify the exact 0.46.0 pre-alpha source
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `composer.json`, `package.json`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Generate versions and changelogs mechanically; preserve old receipt identity. Certify the exact candidate before promotion. Qualify the PHP alias with a default-runtime consumer proof and verify Java's staged POM points to its independently bumped component tag and immutable source. Protected publication follows the exact certified version event.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the generated source for idempotence, and verify historical public receipts are unchanged."
  - "Run `bun run validate` and `bun run typecheck`. Qualify exact tagged PDF text and structure, native CLI and Preview resume download, then require hosted certification at the exact proposed SHA."
  - "When PHP adopts the certified worker, run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` at the exact committed package source. Validate the numeric alias qualification and retain the prior public Composer receipt."
  - "For the next Java version, verify the isolated candidate POM uses the exact concrete component tag and the immutable promoted source coordinate. Preserve the prior staged 0.3.4 artifact."
- shipped-in: `c5330160ecbf`
- ledger: {"activeMs":1955676,"agent":"gpt-6.2-sol","at":"2026-12-27T22:53:31.676Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-54982913-S1/prepare-0-46-0","wallMs":2679676}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the generated source for idempotence, and verify historical public receipts are unchanged.
- Run `bun run validate` and `bun run typecheck`. Qualify exact tagged PDF text and structure, native CLI and Preview resume download, then require hosted certification at the exact proposed SHA.
- When PHP adopts the certified worker, run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` at the exact committed package source. Validate the numeric alias qualification and retain the prior public Composer receipt.
- For the next Java version, verify the isolated candidate POM uses the exact concrete component tag and the immutable promoted source coordinate. Preserve the prior staged 0.3.4 artifact.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:03:02.016Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-54982913-all-G2/work"}
