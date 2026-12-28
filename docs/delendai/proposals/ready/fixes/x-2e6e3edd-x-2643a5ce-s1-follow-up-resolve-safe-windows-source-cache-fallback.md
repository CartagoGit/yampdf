---
id: x-2e6e3edd
title: "x-2643a5ce S1 follow-up: Resolve safe Windows source cache fallback"
kind: fix
status: ready
type: proposal
track: core
date: 2026-12-28
follows: x-2643a5ce S1
---

# x-2e6e3edd — x-2643a5ce S1 follow-up: Resolve safe Windows source cache fallback

## goal

Meet the criteria gpt-6.2-sol found unmet in x-2643a5ce S1:

- Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test.: The hosted Windows native-consumer run 52233301685 successfully resolved and verified the real per-user engine path, but its Windows job 161525949259 does not run the required native cache ACL refusal test. That test passed in the separate offline-platform job 161583720480. Wire the existing test immediately after browser provisioning in the sandboxed Windows native-consumer job, preserve its one-test execution guard, and verify both steps in the same hosted job.

## why

The review of x-2643a5ce S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-2643a5ce: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Resolve safe Windows source cache fallback
- **Status**: pending
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/io/user_cache_service.rs`, `libs/native/chrome-toolchain.helper.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `tools/scripts/rust/chrome-toolchain.spec.ts`
- **Gate**: e2e
- **Decisions**: Recognized source checkouts on Windows may use the per-user cache when the repository legacy cache ancestry cannot safely protect a new leaf; explicit non-source package homes retain fail-closed legacy behavior. Centralize the resolver so status, ensure and discovery agree. Do not change pinned/offline policy.
- acceptance:
  - "Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test. — proven by tools/scripts/rust/chrome-toolchain.spec.ts"

## acceptance

- Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test. — proven by tools/scripts/rust/chrome-toolchain.spec.ts
