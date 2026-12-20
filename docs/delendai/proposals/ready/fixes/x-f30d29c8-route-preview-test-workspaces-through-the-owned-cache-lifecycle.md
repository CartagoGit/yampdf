---
id: x-f30d29c8
title: "Route Preview test workspaces through the owned cache lifecycle"
kind: fix
status: ready
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:29:06.020Z
---

# x-f30d29c8 — Route Preview test workspaces through the owned cache lifecycle

## goal

Make high-impact Preview browser, projection, hot-reload and merge-performance test workspaces use the shared owned cache lifecycle with process-aware cleanup and bounded retained evidence.

## why

Current Preview suites create browser profiles and generated workspaces directly under .cache/yampdf or /tmp. Browser children can outlive a failed test, and large merge/projection runs intentionally retain evidence. The repository cache service is the single lifecycle owner, but it is not yet canonical on the current develop checkout; this proposal records the disjoint follow-up scope for implementation after x-f5d1eadf lands.

## non-goals

- Do not implement or duplicate the cache lifecycle service from this author-only proposal.
- Do not prune real caches, runtime engines, user data, release receipts, or retained benchmark evidence.
- Do not rewrite existing browser, projection, hot-reload, merge, or large-output assertions.

## slices

- global_gate: none

### S1 — Share owned Preview workspace and browser lifecycle primitives
- **Status**: pending
- **Files**: `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/hot-reload.spec.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/sdk-execution.spec.ts`, `apps/preview/tests/merge-performance.spec.ts`, `apps/preview/tests/merge-session.spec.ts`, `tools/scripts/cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `new:libs/native/repository-cache.service.ts`
- **Gate**: none
- **Decisions**: The cache implementation remains one shared service in tools/scripts/cache/repository-cache.service.ts; libs/native/repository-cache.service.ts is a single re-export facade so Preview application tests do not import tools directly. No second cleanup policy is introduced.
- acceptance:
  - "Run `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/projection.spec.ts apps/preview/tests/merge-session.spec.ts --bail`; prove setup failure and assertion failure stop browser/container children before profile/workspace cleanup."
  - "Run `bun test apps/preview/tests/hot-reload.spec.ts apps/preview/tests/merge-performance.spec.ts apps/preview/tests/sdk-execution.spec.ts --bail`; prove repeated runs leave bounded owned workspaces and preserve existing evidence receipts."
  - "Run `bun run typecheck` and `bun run validate`; prove the implementation reuses `tools/scripts/cache/repository-cache.service.ts` and does not add a second cleanup policy."

## acceptance

- Run `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/projection.spec.ts apps/preview/tests/merge-session.spec.ts --bail`; prove setup failure and assertion failure stop browser/container children before profile/workspace cleanup.
- Run `bun test apps/preview/tests/hot-reload.spec.ts apps/preview/tests/merge-performance.spec.ts apps/preview/tests/sdk-execution.spec.ts --bail`; prove repeated runs leave bounded owned workspaces and preserve existing evidence receipts.
- Run `bun run typecheck` and `bun run validate`; prove the implementation reuses `tools/scripts/cache/repository-cache.service.ts` and does not add a second cleanup policy.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T13:29:12.468Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-f30d29c8-all/work"}
