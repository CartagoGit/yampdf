---
id: x-f9cbd097
title: "Specify and verify C ABI output ownership on incomplete calls"
kind: fix
status: done
type: proposal
track: core
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T00:50:08.447Z
shipped-in:
  - "2c5c728a238f1148184c8bc8b9f3d4e5f5969e2f"
---

# x-f9cbd097 — Specify and verify C ABI output ownership on incomplete calls

## goal

Document the already-shipped null-output guard and test that no caller slot changes or becomes owned when any required output slot is missing.

## why

Audit Y16 found that the C header promises an allocated diagnostic on every error. The implementation returns before touching any slot when one output is null. A caller following that promise could free stale storage.

## non-goals

- Do not change the ABI, return codes, allocation rules or worker transport.

## slices

- global_gate: none

### S1 — Test all seven missing-output combinations and distinguish ordinary diagnostics
- **Status**: done
- **Files**: `product/yampdf/core/include/yampdf.h`, `product/yampdf/core/src/abi/capi_service.rs`, `product/yampdf/core/tests/abi_spec.rs`
- **Gate**: type
- **Decisions**: Keep the fail-before-write guarantee, describe the preconditions for non-null pointers in both public interfaces and use sentinels to exercise the exact public boundary.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test abi_spec` and verify all missing-output combinations leave supplied slots unchanged while valid output slots receive a releasable diagnostic on error."
  - "Run `bun run validate` and compile a C99 and a C++11 translation unit with the public header."
- shipped-in: `2a7de3d4d0fd`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 2c5c728a238f, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Cargo ABI spec passed 3 tests, covering all seven missing-output masks and unchanged supplied slots. (2) bun run validate passed; C99 and C++11 header syntax-only compilation passed with strict warnings. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: abi-slots-rust.log, abi-slots-headers.log and abi-slots-validate.log on 2a7de3d4d

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test abi_spec` and verify all missing-output combinations leave supplied slots unchanged while valid output slots receive a releasable diagnostic on error.
- Run `bun run validate` and compile a C99 and a C++11 translation unit with the public header.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":152759,"agent":"gpt-6.3-astra","at":"2027-01-02T00:50:13.343Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f9cbd097-all/abi-slots","wallMs":152759}
