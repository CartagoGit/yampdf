---
id: x-2643a5ce
title: "Use the secure per-user cache when a Windows source checkout legacy root is unsafe"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T14:44:52.361Z
shipped-in:
  - "c4b9dcbb70c6"
---

# x-2643a5ce — Use the secure per-user cache when a Windows source checkout legacy root is unsafe

## goal

Keep ordinary Windows source and installed engine provisioning fail-closed while selecting the secure per-user cache when a recognized source checkout legacy cache path has unsafe inherited replacement rights.

## why

The exact hosted native-consumer Windows run 50638434391 at canonical 04bdeb3a builds successfully but fetch-engine rejects the source checkout legacy cache path as unsafe due to inherited ACLs. The fix must resolve a secure per-user fallback in native path selection, not mask the path with workflow environment changes.

## non-goals

- No trust weakening for explicit non-source YAMPDF_HOME or unsafe existing caches.
- No workflow-only LOCALAPPDATA override, registry publication, or S2 policy integration.

## slices

- global_gate: none

### S1 — Resolve safe Windows source cache fallback
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/io/user_cache_service.rs`, `libs/native/chrome-toolchain.helper.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `tools/scripts/rust/chrome-toolchain.spec.ts`
- **Gate**: e2e
- **Decisions**: Recognized source checkouts on Windows may use the per-user cache when the repository legacy cache ancestry cannot safely protect a new leaf; explicit non-source package homes retain fail-closed legacy behavior. Centralize the resolver so status, ensure and discovery agree. Do not change pinned/offline policy.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test engine_status_spec -- --test-threads=1` and `cargo check --locked --offline --all-targets --manifest-path product/yampdf/core/Cargo.toml`."
  - "The TypeScript native helper must query the engine manager's resolved status path after ensure; it must never reconstruct a Windows legacy path after the native resolver selected a per-user fallback."
  - "The native `path` query is read-only and cheap: it returns the resolver candidate without compiling, downloading or hashing; TypeScript queries it only on Windows when the native binary already exists."
  - "ACL diagnostics identify the rejected path and relevant replacement/write rights mask; inherit-only ancestor ACEs are accepted only for child-creation validation, never for actual cache objects."
  - "Run `bun run validate`."
  - "Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test."
- ledger: {"activeMs":691495,"agent":"gpt-5.6-luna","at":"2026-12-20T14:56:35.495Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-2643a5ce-all/work","wallMs":691495}
- shipped-in: `c4b9dcbb70c6`
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6.2-sol
- follow-up: x-2e6e3edd
- review-log: requested_changes by gpt-6.2-sol — Linux status tests, locked offline all-target Cargo check, validate and three Chrome helper tests passed. Source inspection confirms the read-only native path query, Windows-only caller guard and protected fallback. This verdict is for the missing same-job qualification; both behaviors were observed in separate successful jobs.; unmet: Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test. => The hosted Windows native-consumer run 52233301685 successfully resolved and verified the real per-user engine path, but its Windows job 161525949259 does not run the required native cache ACL refusal test. That test passed in the separate offline-platform job 161583720480. Wire the existing test immediately after browser provisioning in the sandboxed Windows native-consumer job, preserve its one-test execution guard, and verify both steps in the same hosted job.

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test engine_status_spec -- --test-threads=1` and `cargo check --locked --offline --all-targets --manifest-path product/yampdf/core/Cargo.toml`.
- Run `bun run validate`.
- Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T14:45:02.533Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-2643a5ce-all/work"}
