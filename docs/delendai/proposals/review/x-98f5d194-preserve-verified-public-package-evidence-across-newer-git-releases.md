---
id: x-98f5d194
title: "Preserve verified public package evidence across newer Git releases"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:23:58.595Z
---

# x-98f5d194 — Preserve verified public package evidence across newer Git releases

## goal

Report the latest recorded public package independently from the carried Rust, Python, PHP and Java release using its own component revision and validated receipt.

## why

Develop currently hides four recorded public packages when their component advances on Git because receipt validation compares against the newer release revision or worker adoption. This removes valid registry evidence from the package catalog until each new package is published.

## non-goals

- Registry writes, new metadata sources, changes to release certification, and exposing a previous version as installation evidence for a newer candidate.

## slices

- global_gate: none

### S1 — Separate historical publication receipts from carried installation proof
- **Status**: review
- **Files**: `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`
- **Gate**: type
- **Decisions**: Validate previous public evidence for its own package, version, revision and proof. Validate an exact-version public receipt against the released component revision and the applicable PHP worker adoption. Keep exact carried installation and alpha release gates based on current-version proof. Reject unrecorded, mismatched and ahead-of-Git publication evidence.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts` with historical and exact receipt fixtures across the four registries."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`. Resolve the actual checked-in catalog and verify historical public evidence appears without changing carried installation commands or publishing anything."
- shipped-in: `f6f0466aae3f`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts` with historical and exact receipt fixtures across the four registries.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`. Resolve the actual checked-in catalog and verify historical public evidence appears without changing carried installation commands or publishing anything.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:24:09.880Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-98f5d194-all-G3/preserve-historical-public-package-evidence"}
