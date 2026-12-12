---
id: x-120ef7ee
title: "Keep the synthetic Preview release proof compatible with native dependencies"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.19
createdAt: 2026-12-12T00:12:13.898Z
---

# x-120ef7ee — Keep the synthetic Preview release proof compatible with native dependencies

## goal

Restore the hermetic Preview Git release proof on hosted runners while exercising native dependency generation with the synthetic repository.

## why

The develop PR gate for b6072b97 failed deterministically in run 48903263128. The real compatibility process spawned by prepare.script.ts imports the shared native platform catalog, but the synthetic Preview release fixture copied only the release engine. The compatibility generator also expects a TypeScript package and a numeric core version. The failure is independent of browser code and blocks exact release certification.

## non-goals

- Do not disable compatibility validation or alter production release history.
- Do not publish to any registry.

## slices

- global_gate: none

### S1 — Run the real compatibility generator in the Preview fixture
- **Status**: review
- **Files**: `tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: type
- **Decisions**: Copy the canonical runtime catalog by its real repository path, and provide a synthetic TypeScript manifest and core ledger value. Keep Preview the only released fixture component. Assert the canonical native dependency map is generated and the repeat runs stay idempotent.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ --timeout 60000` passes with the same real compatibility generator and retains Preview Git-only release coverage."
  - "`bun run validate` succeeds without changing any registry, real manifest, tag or published ledger."
- ledger: {"activeMs":38565,"agent":"gpt-6.2-sol","at":"2026-12-12T00:15:14.565Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-120ef7ee-S1/restore-native-preview-release-fixture","wallMs":38565}
- shipped-in: `ce19cd36f9ef`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun test tools/scripts/release/engine/tests/ --timeout 60000` passes with the same real compatibility generator and retains Preview Git-only release coverage.
- `bun run validate` succeeds without changing any registry, real manifest, tag or published ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T00:12:16.855Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-120ef7ee-all/work"}
