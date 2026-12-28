---
id: x-70204232
title: "Create a private Windows managed cache DACL under inherited user profile paths"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T14:21:22.508Z
shipped-in:
  - "95aa6b0dd77b"
---

# x-70204232 — Create a private Windows managed cache DACL under inherited user profile paths

## goal

Allow the managed engine and Sass caches to create a private user-owned Windows cache leaf when ordinary LOCALAPPDATA ancestors carry safe inherited profile grants, while continuing to reject existing cache objects or grants that permit another user to modify or replace cache contents.

## why

The exact hosted Windows native-consumer run for f-2e452354 S1 fails before provisioning because the normal runner LOCALAPPDATA ancestry has inherited grants rejected by the strict cache validator. The product must create and verify its own private cache DACL instead of relying on a workflow-only alternate root, while preserving the negative Everyone Modify test and no broad trust weakening.

## non-goals

- No workflow-only environment workaround as the product fix.
- No weakening of existing-cache validation or acceptance of other-user write grants.
- No changes to S2 engine policy/planner/worker integration, browser downloads, registry publication, or user data outside the managed cache leaf.

## slices

- global_gate: none

### S1 — Harden Windows cache-leaf creation and prove inherited-parent handling
- **Status**: done
- **Files**: `product/yampdf/core/src/io/user_cache_service.rs`, `product/yampdf/core/tests/engine_status_spec.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `product/yampdf/core/tests/managed_engine_lock_spec.rs`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `.github/workflows/pr.yml`
- **Gate**: e2e
- **Decisions**: On Windows, create the managed cache leaf with an explicit owner/SYSTEM DACL and disabled inheritance (or an equivalent narrowly scoped native security descriptor), then validate the opened leaf and all existing cache descendants. Treat ordinary inherited profile ancestors as path containers only when they cannot replace the already-private cache leaf; reject unsafe existing ancestors where replacement remains possible. Preserve the test that grants Everyone Modify to a file and directory and requires refusal/no child creation. Keep Unix behavior unchanged. The hosted Windows ACL leg must execute against the actual default product path, not a workflow-only alternate LOCALAPPDATA.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib io::user_cache_service::tests -- --test-threads=1` and the S1 trust/download/status/lock suites on Linux with exit 0."
  - "Run `cargo check --locked --offline --all-targets --manifest-path product/yampdf/core/Cargo.toml` and `bun run validate` with exit 0."
  - "Scenario: the exact hosted Windows x64 offline-platform leg runs `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib io::user_cache_service::tests::native_windows_acl_refuses_other_user_write_access -- --exact --test-threads=1`; it uses the normal LOCALAPPDATA-derived product path, passes private cache creation, refuses Everyone Modify on existing file and directory, and proves no child is created after refusal."
- ledger: {"activeMs":493893,"agent":"gpt-5.6-luna","at":"2026-12-20T14:35:24.893Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-70204232-S1/create-a-private-windows-managed-cache-dacl","wallMs":493893}
- shipped-in: `95aa6b0dd77b`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 95aa6b0dd77b, validate exit 0 and tests 22/22 claimed, no recorded run cited; acceptance 3/3: (1) Linux review checkout: 3 cache utility, 3 engine status, 9 engine trust, 4 managed lock and 2 download budget tests passed. (2) Locked offline Cargo all-target check and bun run validate passed. (3) The exact Windows x64 offline-platform job 161583720480 for 48320f3a36c221f965e210d22efae01f8dd98a98 executed the native ACL test once and passed. The test cre… — Validated the deployed ACL behavior after both changes. Original run 50638434391 failed during source-checkout provisioning before reaching the per-user cache and is not counted as passing. The resolver correction belongs to x-2643a5ce; the Windows passing evidence includes it. The ACL refusal test itself is unchanged from the delivered slice.

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib io::user_cache_service::tests -- --test-threads=1` and the S1 trust/download/status/lock suites on Linux with exit 0.
- Run `cargo check --locked --offline --all-targets --manifest-path product/yampdf/core/Cargo.toml` and `bun run validate` with exit 0.
- Scenario: the exact hosted Windows x64 offline-platform leg runs `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib io::user_cache_service::tests::native_windows_acl_refuses_other_user_write_access -- --exact --test-threads=1`; it uses the normal LOCALAPPDATA-derived product path, passes private cache creation, refuses Everyone Modify on existing file and directory, and proves no child is created after refusal.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T14:21:30.088Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-70204232-all/work"}
