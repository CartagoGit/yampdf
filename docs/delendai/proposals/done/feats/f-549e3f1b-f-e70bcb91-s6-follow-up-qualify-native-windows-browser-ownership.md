---
id: f-549e3f1b
title: "f-e70bcb91 S6 follow-up: Qualify native Windows browser ownership"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S6
shipped-in:
  - "744a69d0c62f"
---

# f-549e3f1b — f-e70bcb91 S6 follow-up: Qualify native Windows browser ownership

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S6:

- `bun tools/scripts/package/npm-native-smoke.script.ts` proves offline npm install and ESM and CJS use of the installed Windows worker. The hosted renderer smoke verifies the same binary digest, rendered geometry and zero owned orphan processes.: hosted Windows npm smoke failed with `Windows process evidence failed: SystemError: spawnSync powershell.exe ETIMEDOUT`; `Render offline through the certified npm worker` was skipped.

## why

The review of f-e70bcb91 S6 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Qualify native Windows browser ownership
- **Status**: done
- **Files**: `product/yampdf/core/toolchain/chrome-headless-shell.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/io/process_guard.rs`, `product/yampdf/core/src/io/mod.rs`, `new:product/yampdf/core/src/io/windows_browser_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `docs/engine-management.md`, `.github/workflows/native-consumer.yml`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/package/managed-renderer-smoke.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `new:product/yampdf/core/tests/windows_engine_spec.rs`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves offline npm install and ESM and CJS use of the installed Windows worker. The hosted renderer smoke verifies the same binary digest, rendered geometry and zero owned orphan processes. — proven by a spec `delendai work deliver` runs"
- shipped-in: `744a69d0c62f`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 744a69d0c62f, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 1/1: (1) retained hosted native-consumer proof 49585802918 covers all five targets with offline ESM/CJS, matching engine 158.0.8127.107, rendered geometry 119.973x59.94… — Independent gpt-5.6-luna review in G56. Exact source 744a69d0c62f reviewed. Platform receipts and historical Windows artifacts agree; all five targets report startup/preview pass and package smoke success. Approval scoped to f-549e3f1b S1; no package publication or release certification claim.

## acceptance

- `bun tools/scripts/package/npm-native-smoke.script.ts` proves offline npm install and ESM and CJS use of the installed Windows worker. The hosted renderer smoke verifies the same binary digest, rendered geometry and zero owned orphan processes.
