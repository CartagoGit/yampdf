---
id: x-01029f4c
title: "Run the Python contract code suite across both worker launch paths"
kind: fix
status: ready
type: proposal
track: quality
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T15:15:37.353Z
---

# x-01029f4c — Run the Python contract code suite across both worker launch paths

## goal

Restore the Python contract-code test that exercises ENOEXEC and run the suite automatically alongside the other ordinary Python binding tests.

## why

Current develop reproduces test_other_os_launch_errors_are_engine_unavailable failing IO_ERROR versus ENGINE_UNAVAILABLE in test_contract_codes.py (6 pass, 1 fail), while test_errors.py passes 8 tests. The older mock patches subprocess.run, but Linux launches with Popen. The audit's real ENOEXEC still mapped to ENGINE_UNAVAILABLE. This is demonstrated test coverage drift, not a confirmed product class regression.

## non-goals

- Change production error taxonomy to satisfy a stale test
- Run optional signing toolchain coverage as part of the ordinary Python job

## slices

- global_gate: none

### S1 — Use a real invalid-executable transport fixture and one maintained entrypoint
- **Status**: pending
- **Files**: `product/yampdf/bindings/python/tests/test_contract_codes.py`, `tools/scripts/bindings/test-bindings.script.ts`, `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`
- **Gate**: type
- **Decisions**: Use an executable text file without a recognized executable format to exercise the real POSIX worker launch and preserve the original error taxonomy assertion. Have both ordinary CI workflows invoke the maintained Python suite runner. Keep each suite identified in the log and leave optional signature tests to their existing routes.
- acceptance:
  - "`python3 product/yampdf/bindings/python/tests/test_contract_codes.py` and `bun tools/scripts/bindings/test-bindings.script.ts python` verify the contract-code suite and ordinary Python errors along the actual worker launch boundary."
  - "`bun run typecheck` and `bun run validate` exit 0."

## acceptance

- `python3 product/yampdf/bindings/python/tests/test_contract_codes.py` and `bun tools/scripts/bindings/test-bindings.script.ts python` verify the contract-code suite and ordinary Python errors along the actual worker launch boundary.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T15:15:44.320Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-01029f4c-all/python-contract-worker-launch"}
