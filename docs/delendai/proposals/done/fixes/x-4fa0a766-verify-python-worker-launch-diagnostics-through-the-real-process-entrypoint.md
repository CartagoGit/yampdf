---
id: x-4fa0a766
title: "Verify Python worker launch diagnostics through the real process entrypoint"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T14:05:37.992Z
shipped-in:
  - "e34b4430a9d0"
---

# x-4fa0a766 — Verify Python worker launch diagnostics through the real process entrypoint

## goal

Prove the Python SDK reports operating-system launch failures as ENGINE_UNAVAILABLE in its normal process entrypoint, and exercise the shared error table on CI.

## why

The audit reproduced the existing launch test intercepting subprocess.run while Linux actually uses subprocess.Popen. The fallback real child exited with no frames, producing IO_ERROR. The corrected synthetic invalid-format executable triggers the real launch error and the public seven-case suite passes on Linux. Both routine GitHub Python lanes currently omit this suite.

## non-goals

- Change SDK process management, error codes, transport or worker launch policy.

## slices

- global_gate: none

### S1 — Exercise real launch failure in the Python error table and run it in CI
- **Status**: done
- **Files**: `product/yampdf/bindings/python/tests/test_contract_codes.py`, `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`
- **Gate**: none
- **Decisions**: Use an owned synthetic executable with invalid format in the existing POSIX shell-oriented suite. Check the original OSError errno and binding code without patching a subprocess implementation. Run the literal suite in both hosted Linux Python lanes.
- acceptance:
  - "Run `python3 product/yampdf/bindings/python/tests/test_contract_codes.py` and verify all seven cases pass, including the real launch failure and the distinct post-start failure."
  - "Run `bun run validate` and verify both PR and nightly Python jobs invoke the same literal suite without changing environment or production runtime."
- ledger: {"activeMs":160563,"agent":"gpt-6-luna","at":"2026-12-15T14:11:18.563Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-4fa0a766-S1/python-launch-contract-ci","wallMs":160563}
- shipped-in: `e34b4430a9d0`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at e34b4430a9d0, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) python3 product/yampdf/bindings/python/tests/test_contract_codes.py exited 0 with 7/7 tests passing, including the real invalid-format launch ENOEXEC case and … (2) bun run validate exited 0; .github/workflows/pr.yml and nightly.yml each invoke the same literal python3 product/yampdf/bindings/python/tests/test_contract_cod… — Independent gpt-5.6-luna review in owned worktree. Exact shipped-in source e34b4430a9d0 reviewed; source scope is the Python contract test plus PR/nightly workflow steps and proposal state. Fresh literal suite passed 7/7; validate passed. Audit P2 #05 behavior is covered by the synthetic invalid-format executable and the separate post-start failure. Peer approval only; no shared finish and no release certification claim.

## acceptance

- Run `python3 product/yampdf/bindings/python/tests/test_contract_codes.py` and verify all seven cases pass, including the real launch failure and the distinct post-start failure.
- Run `bun run validate` and verify both PR and nightly Python jobs invoke the same literal suite without changing environment or production runtime.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T14:05:54.967Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-4fa0a766-all-G2/work"}
