---
id: x-8e5a783f
title: "Bound managed Chromium downloads and release provisioning resources"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:06:38.837Z
shipped-in:
  - "b09150d0e46e91bec5f5490d524ef9df03519ba5"
---

# x-8e5a783f — Bound managed Chromium downloads and release provisioning resources

## goal

Give managed Chromium downloads an explicit time budget across request and body delivery, with stable diagnostics, isolated staging cleanup, and a usable provisioning lock after failure.

## why

At current source download_verified uses the default ureq 2.12.1 agent while holding the provisioning lock. The cached exact ureq source has no default overall or read deadline. A managed-engine CLI probe with an isolated home and a localhost stream read all five delayed chunks over 2272 ms before rejecting the synthetic hash and cleaning the staging tree. That proves the body path and cleanup without calling the real distribution endpoint. The audit asks for controlled timeout and cleanup coverage. See https://docs.rs/crate/ureq/2.12.1/source/src/agent.rs and https://docs.rs/crate/ureq/2.12.1/source/FUTURE.md for the pinned client and its connect/DNS caveats.

## non-goals

- Use a shorter timeout to bypass checksum, archive size or activation checks
- Trigger downloads from the rendering API or from offline mode
- Upgrade the HTTP client or change the browser pin unless independently needed

## slices

- global_gate: none

### S1 — Apply explicit body and connection budgets to managed provisioning
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `new:product/yampdf/core/tests/engine_download_budget_spec.rs`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: Use the existing positive, capped engine timeout convention for YAMPDF_ENGINE_DOWNLOAD_TIMEOUT_MS. Set a 120-second default across headers and body and retain the 30-second TCP connection default within that budget for short requests. Preserve ureq 2.12.1 and document connection precedence, TLS socket timeouts and uninterruptible system DNS. Reject a late result before activation, reject excessive Content-Length early when transfer framing permits it, and keep the streamed size, checksum, extraction, staging and provisioning lock checks. Use only a localhost server and synthetic archive contents.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_download_budget_spec -- --test-threads=1` proves a delayed header and an actively trickling body both terminate with a stable timeout under the configured budget; scratch and partial activation are absent and a fresh attempt reacquires the lock."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test managed_engine_lock_spec -- --test-threads=1` preserves process-owned lock semantics, and the budget suite checks fast incorrect digest, size rejection and offline no-request behavior with the same test server."
  - "`bun run validate` passes."
- ledger: {"activeMs":850936,"agent":"gpt-6.2-sol","at":"2026-12-13T11:22:46.936Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-8e5a783f-S1/bound-managed-chromium-downloads-and-release","wallMs":850936}
- shipped-in: `450c5a9b9fe6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b09150d0e46e, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 3/3: (1) 2 tests passed: delayed headers and trickled bodies timed out, oversized/offline checks passed, lock cleanup and retry were exercised. (2) 3 tests passed; crashed owners, legacy PID/marker handling, and provision lock child behavior passed. (3) validate: PASS, with exit code 0. — Reviewed candidate b09150d0e46e91bec5f5490d524ef9df03519ba5 in the review worktree. Both Rust acceptance specs passed (5 tests total), and bun run validate passed.

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_download_budget_spec -- --test-threads=1` proves a delayed header and an actively trickling body both terminate with a stable timeout under the configured budget; scratch and partial activation are absent and a fresh attempt reacquires the lock.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test managed_engine_lock_spec -- --test-threads=1` preserves process-owned lock semantics, and the budget suite checks fast incorrect digest, size rejection and offline no-request behavior with the same test server.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:06:41.419Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-8e5a783f-all/work"}
