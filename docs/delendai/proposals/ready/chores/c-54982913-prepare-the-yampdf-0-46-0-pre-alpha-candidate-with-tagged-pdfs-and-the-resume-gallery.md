---
id: c-54982913
title: "Prepare the YamPdf 0.46.0 pre-alpha candidate with tagged PDFs and the resume gallery"
kind: chore
status: ready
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
- **Status**: pending
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/runner/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `apps/preview/src/server/version.constant.ts`
- **Gate**: type
- **Decisions**: Use the mechanically generated lifecycle, version and changelog state. Preserve all public receipts, certify the exact current candidate, and use the npm-only promotion scope.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the generated source for idempotence, and verify historical public receipts are unchanged."
  - "Run `bun run validate` and `bun run typecheck`. Qualify exact tagged PDF text and structure, native CLI and Preview resume download, then require hosted certification at the exact proposed SHA."

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the generated source for idempotence, and verify historical public receipts are unchanged.
- Run `bun run validate` and `bun run typecheck`. Qualify exact tagged PDF text and structure, native CLI and Preview resume download, then require hosted certification at the exact proposed SHA.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:03:02.016Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-54982913-all-G2/work"}
