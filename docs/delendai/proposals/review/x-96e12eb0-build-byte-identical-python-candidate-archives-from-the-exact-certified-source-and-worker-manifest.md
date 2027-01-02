---
id: x-96e12eb0
title: "Build byte-identical Python candidate archives from the exact certified source and worker manifest"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:07:11.617Z
---

# x-96e12eb0 — Build byte-identical Python candidate archives from the exact certified source and worker manifest

## goal

Ensure repeated clean Python candidate rehearsals of the same certified package release produce identical wheel and sdist SHA-256 without mutating any already published version.

## why

PyPI first upload succeeded for the independently versioned package, but a full hosted retry rebuilt different archive hashes. Existing public bytes are immutable and must be recovered by their original receipt. Future archives must be reproducible even when staging mtimes, directory paths, gzip headers and builder invocation time differ.

## non-goals

- No upload, registry authentication, removal or replacement of an existing public package, no rebuild used as substitute for previously published bytes, no second toolbox image.

## slices

- global_gate: none

### S1 — Pin build epoch to certified commit and normalize Python archive container metadata
- **Status**: review
- **Files**: `tools/scripts/package/registry-candidate.script.ts`, `new:tools/scripts/package/python-archive-builder.service.ts`, `new:tools/scripts/package/python-archive-builder.spec.ts`
- **Gate**: type
- **Decisions**: Use the exact certified source commit timestamp as SOURCE_DATE_EPOCH; set UTC and deterministic hash seed in existing Python no-isolation builder. Preserve semantic content, package metadata and RECORD digests while normalizing ZIP entry order/timestamps/mode and TAR owner/mode/timestamps/order plus gzip header. Reject unsafe paths, symlink/hardlink/special members and excessive archive bounds. Use existing Python stdlib in the pinned reusable toolbox for container normalization, no host package installs; stage archives only once and verify exact candidate file digests. Existing published bytes and historic receipt remain untouched.
- acceptance:
  - "Run bun test tools/scripts/package/python-archive-builder.spec.ts with two independently clean builds of the real SDK source, certified worker manifest and fixed epoch in the existing toolbox; assert wheel and sdist sizes and SHA-256 match, strict Twine check and payload metadata unchanged."
  - "Run `bun run typecheck` and `bun run validate`; no registry write and no mutation of historic publication receipts."
- shipped-in: `f013292fbdbd`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run bun test tools/scripts/package/python-archive-builder.spec.ts with two independently clean builds of the real SDK source, certified worker manifest and fixed epoch in the existing toolbox; assert wheel and sdist sizes and SHA-256 match, strict Twine check and payload metadata unchanged.
- Run `bun run typecheck` and `bun run validate`; no registry write and no mutation of historic publication receipts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1267989,"agent":"gpt-6.2-sol","at":"2026-12-20T23:29:50.989Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-96e12eb0-all/python-deterministic-archives","wallMs":1267989}
