---
id: x-d487b6aa
title: "Use the native per-user cache root in installed SDK receipts"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T15:19:04.733Z
shipped-in:
  - "fc8267dbd820e692a64a45f7558c9509243d4b1b"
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
- **Status**: done
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `libs/native/chrome-toolchain.helper.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/consumer-runtime-smoke.spec.ts` and `bun run typecheck` pass with a platform-aware expected engine cache root in `tools/scripts/package/npm-native-smoke.script.ts`."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` resolves Linux XDG/HOME, macOS HOME/Library/Caches, and Windows LOCALAPPDATA exactly as native `user_cache_base`; macOS receipt lookup no longer assumes `.cache`."
  - "`.github/workflows/native-consumer.yml` remains unchanged and `bun run validate` passes with no product runtime behavior changes."
- shipped-in: `8b777b384368`
- ledger: {"activeMs":398000,"agent":"gpt-5.6-luna","at":"2026-12-20T15:25:08.691Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-d487b6aa-S1/use-the-native-per-user-cache-root-in-installed","wallMs":398000}
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/consumer-runtime-smoke.spec.ts @8f8f190
- review-log: approved by gpt-6-luna — verified at fc8267dbd820, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) 3/3 tests; typecheck exit 0. (2) Hosted native-consumer run 50644218962 all five platform jobs success; exact verified artifacts recorded under release-0.37.0/native-corrective. (3) Diff limited to helper, smoke script, receipt docs; workflow unchanged; validate exit 0. — Independent review exact merge fc8267dbd820e692a64a45f7558c9509243d4b1b. Focused consumer-runtime smoke 3/3 tests, typecheck exit 0, validate exit 0. Hosted native consumer run 50644218962 terminal success across all five jobs; verified artifact digests/evidence at release-0.37.0/native-corrective. Diff resolves Linux XDG/HOME, macOS HOME/Library/Caches and Windows LOCALAPPDATA per user cache, keeps workflow unchanged. No findings.

## acceptance

- `bun test tools/scripts/package/consumer-runtime-smoke.spec.ts` and `bun run typecheck` pass with a platform-aware expected engine cache root in `tools/scripts/package/npm-native-smoke.script.ts`.
- `bun tools/scripts/package/npm-native-smoke.script.ts` resolves Linux XDG/HOME, macOS HOME/Library/Caches, and Windows LOCALAPPDATA exactly as native `user_cache_base`; macOS receipt lookup no longer assumes `.cache`.
- `.github/workflows/native-consumer.yml` remains unchanged and `bun run validate` passes with no product runtime behavior changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T15:19:13.757Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-d487b6aa-all/work"}
