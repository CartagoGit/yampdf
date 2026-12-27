---
id: x-f30d29c8
title: "Route Preview test workspaces through the owned cache lifecycle"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:29:06.020Z
shipped-in:
  - "afd67e2a00e861c463c1e4b05720196caea84c34"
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
- **Status**: done
- **Files**: `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/hot-reload.spec.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/sdk-execution.spec.ts`, `apps/preview/tests/merge-performance.spec.ts`, `apps/preview/tests/merge-session.spec.ts`, `tools/scripts/cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `new:libs/repository-cache/repository-cache.service.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/projection.spec.ts apps/preview/tests/merge-session.spec.ts --bail`; prove setup failure and assertion failure stop browser/container children before profile/workspace cleanup."
  - "Run `bun test apps/preview/tests/hot-reload.spec.ts apps/preview/tests/merge-performance.spec.ts apps/preview/tests/sdk-execution.spec.ts --bail`; prove repeated runs leave bounded owned workspaces and preserve existing evidence receipts."
  - "Run `bun run typecheck` and `bun run validate`; prove the implementation reuses `tools/scripts/cache/repository-cache.service.ts` and does not add a second cleanup policy."
- shipped-in: `c0c6276f4ab4`
- ledger: {"activeMs":1758322,"agent":"gpt-6.2-sol","at":"2026-12-27T21:52:38.322Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-f30d29c8-S1-G2/preview-owned-workspaces","wallMs":2557322}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at afd67e2a00e8, validate exit 0 and tests 122/122 claimed, no recorded run cited; acceptance 3/3: (1) Reviewed exact lifecycle code and execution logs: 97 passed, 2 SDK fixture skips, 852 assertions, owned process teardown before disposal and actual scroll rast… (2) 12 passed and 5 opt-in skips per run; preserved all original receipt digests and 1000-page PDF verified by independent tools; zero disposable workspaces remain… (3) Typecheck and the exact refreshed DelendAI gate passed; 13 cache cases passed. Shared library owns policy and original tool entry point re-exports it. — MAI Code 2 Flash independently approved the exact delivered diff after examining ownership, browser teardown and real drawImage capture. Tests are documented implementation evidence; 7 fixture/opt-in cases were skipped.

## acceptance

- Run `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/projection.spec.ts apps/preview/tests/merge-session.spec.ts --bail`; prove setup failure and assertion failure stop browser/container children before profile/workspace cleanup.
- Run `bun test apps/preview/tests/hot-reload.spec.ts apps/preview/tests/merge-performance.spec.ts apps/preview/tests/sdk-execution.spec.ts --bail`; prove repeated runs leave bounded owned workspaces and preserve existing evidence receipts.
- Run `bun run typecheck` and `bun run validate`; prove the implementation reuses `tools/scripts/cache/repository-cache.service.ts` and does not add a second cleanup policy.

## Implementation evidence

Verified on Linux x64 under WSL2 with Bun 1.4.5, the Docker toolbox and the checksum-verified Chrome for Testing 158.0.8127.107. The lifecycle implementation and the subsequent rail test correction are in `633744344` and `c0c6276f4`. Application tests and repository tools share the library owner. The original tool entry point re-exports it.

- The full browser, projection and merge-session group passed 97 tests with 2 SDK configuration skips before refreshing from `a2d6a6859`. On the refreshed source, 23 focused tests passed, including startup failure, a browser assertion failure, container cancellation, export and viewer continuity. The original develop test reproduced the stale rail assertion while preserving page-three ink. Its replacement passed with the reverse-scroll regression, observing real raster copies, ink, dimensions, focus and anchor preservation through rail expansion and collapse.
- The full hot-reload, merge-performance and SDK execution group passed repeatedly, including on the refreshed source. Each run passed 12 tests with 5 opt-in skips for large stress workloads or an explicit SDK proof plan. The independent qpdf, Poppler and pypdf checks verified 1,000 output pages. Repeated runs produced the same PDF SHA-256 `42a1b65c9e8c4f312bee21568aae463f6bdc4d82eed7278ce879e2e1317b0f04`. The first run's PDF, expectation manifest and summary hashes remained valid. The checkout had zero disposable fixtures after the runs.
- The cache suite passed all 13 cases on retry after the existing same-day Cargo sweep assertion intermittently retained targets. TypeScript checking and DelendAI's journaled validation passed.

A normal return, startup failure or test assertion failure reaches teardown and removes the workspace after its owned process cleanup. DelendAI worktree retirement can remove the checkout-local files once its children have stopped. An abrupt runner kill can bypass teardown. In that case the cache marker records that teardown proof is missing, so the sweeper retains the files. Automatic reclamation of those interrupted runs still needs durable child and container identities and verification that their processes have exited.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T13:29:12.468Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-f30d29c8-all/work"}
