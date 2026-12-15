---
id: x-6ab21272
title: "Use an unsigned deterministic PDF in npm native smoke"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T04:39:16.890Z
---

# x-6ab21272 — Use an unsigned deterministic PDF in npm native smoke

## goal

Make the packaged npm native smoke exercise successful merge behavior with a valid unsigned PDF fixture.

## why

The packaged merge smoke currently uses a certified signed PDF as its positive input, so the worker correctly rejects it as unsupported instead of exercising merge success.

## non-goals

- Changing signed-document capability policy
- Removing existing signed negative coverage

## slices

- global_gate: none

### S1 — Generate a valid unsigned merge fixture
- **Status**: review
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` creates a deterministic unsigned one-page PDF, preserves paths with spaces, and passes packaged Node CJS/ESM/Bun/Sass assertions; signed rejection remains covered by `product/yampdf/core/tests/bulk_merge_forms_spec.rs`."
- ledger: {"activeMs":138069,"agent":"gpt-5.6-luna","at":"2026-12-15T04:49:36.069Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-6ab21272-S1-G2/npm-native-smoke-unsigned-fixture-implementation","wallMs":138069}
- shipped-in: `87bd97437ef7`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `bun tools/scripts/package/npm-native-smoke.script.ts` creates a deterministic unsigned one-page PDF, preserves paths with spaces, and passes packaged Node CJS/ESM/Bun/Sass assertions; signed rejection remains covered by `product/yampdf/core/tests/bulk_merge_forms_spec.rs`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-15T04:39:26.368Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-6ab21272-all/npm-native-smoke-unsigned-fixture"}
