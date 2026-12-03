---
id: x-b27ab681
title: "Fix Python binding worker path after repo-wide rename (CI regression)"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T14:54:57.474Z
last-transition-id: 96408806-35bc-4362-a31e-fa60fdd637e6
last-correlation-id: 96408806-35bc-4362-a31e-fa60fdd637e6
last-transition-from: in-progress
last-transition-at: 2026-12-03T14:59:30.963Z
shipped-in:
  - "eb50a29d3ed4"
---

# x-b27ab681 — Fix Python binding worker path after repo-wide rename (CI regression)

## goal

Restore the Python binding's worker entry to the renamed core/worker/worker.service.ts so the CI core-suite Python smoke passes again; add a cross-language path-consistency check to the validate gate so renames cannot silently break foreign bindings.

## why

CI on release PR #6 failed: bindings/python/src/yampdf/client.py still pointed at core/worker/worker.ts (renamed to worker.service.ts by r-107ad390). The rename rewrite covered .ts/.md/.php but missed the Python pathlib join form. The TS suite could not catch it because Python tests run only in CI/toolbox.

## non-goals

- No behavior changes beyond the path fix
- No new languages

## slices

- global_gate: none

### S1 — Python worker path fix + gate cross-language path audit
- **Status**: done
- **Files**: `bindings/python/tests/test_contract.py`, `tools/scripts/validate/validate.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with the new cross-language audit: every core module path referenced by bindings/python and bindings/php exists on disk; `python3 bindings/python/tests/test_contract.py` passes locally (host python3 + bun worker) proving the fixed path renders a real PDF"
- shipped-in: `eb50a29d3ed4`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at eb50a29d3ed4, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: python 10/10 OK (Ran 10 tests, exit 0), validate PASS exit 0 with "cross-language core paths (2 refs exist)", negative test (path reverted to worke… — independently reproduced in review worktree: git show --stat dd3a251 confirms client.py + validate.script.ts changed; _WORKER points to worker.service.ts; fetch-engine ok; python contract 10/10 OK; validate PASS; negative proof of audit confirmed then file restored

## acceptance

- `bun run validate` exits 0 with the new cross-language audit: every core module path referenced by bindings/python and bindings/php exists on disk; `python3 bindings/python/tests/test_contract.py` passes locally (host python3 + bun worker) proving the fixed path renders a real PDF
