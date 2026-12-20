---
id: x-d487b6aa
title: "Use the native per-user cache root in installed SDK receipts"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T15:19:04.733Z
---

# x-d487b6aa — Use the native per-user cache root in installed SDK receipts

## goal

Make the installed npm proof locate engine activation receipts using the same platform cache rules as native core.

## why

Linux lanes passed, but macOS lanes rendered successfully and then failed because the proof assumed HOME/.cache while native core uses HOME/Library/Caches on macOS.

## non-goals

- No product cache-policy change
- No browser or worker download changes
- No registry, deployment, or workflow authorization changes

## slices

- global_gate: none

### S1 — S1
- **Status**: review
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `libs/native/chrome-toolchain.helper.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/consumer-runtime-smoke.spec.ts` and `bun run typecheck` pass with a platform-aware expected engine cache root in `tools/scripts/package/npm-native-smoke.script.ts`."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` resolves Linux XDG/HOME, macOS HOME/Library/Caches, and Windows LOCALAPPDATA exactly as native `user_cache_base`; macOS receipt lookup no longer assumes `.cache`."
  - "`.github/workflows/native-consumer.yml` remains unchanged and `bun run validate` passes with no product runtime behavior changes."
- ledger: {"activeMs":101691,"agent":"gpt-5.6-luna","at":"2026-12-20T15:25:08.691Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-d487b6aa-S1/use-the-native-per-user-cache-root-in-installed","wallMs":101691}
- shipped-in: `8b777b384368`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/package/consumer-runtime-smoke.spec.ts @8f8f190

## acceptance

- `bun test tools/scripts/package/consumer-runtime-smoke.spec.ts` and `bun run typecheck` pass with a platform-aware expected engine cache root in `tools/scripts/package/npm-native-smoke.script.ts`.
- `bun tools/scripts/package/npm-native-smoke.script.ts` resolves Linux XDG/HOME, macOS HOME/Library/Caches, and Windows LOCALAPPDATA exactly as native `user_cache_base`; macOS receipt lookup no longer assumes `.cache`.
- `.github/workflows/native-consumer.yml` remains unchanged and `bun run validate` passes with no product runtime behavior changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T15:19:13.757Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-d487b6aa-all/work"}
