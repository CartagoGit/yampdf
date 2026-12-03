---
id: f-0f5a9c94
title: "S5: contract worker transport + functional TS/PHP/Python bindings over local packages"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T05:15:23.350Z
last-transition-id: 0019e966-8b07-455a-8c04-1fc3bbfc2c1a
last-correlation-id: 0019e966-8b07-455a-8c04-1fc3bbfc2c1a
last-transition-from: in-progress
last-transition-at: 2026-12-03T06:26:26.014Z
shipped-in:
  - "272123702754"
---

# f-0f5a9c94 — S5: contract worker transport + functional TS/PHP/Python bindings over local packages

## goal

Roadmap S5 first slice: a contract-level worker (full v0 job JSON on stdin, framed PDF/diagnostics on stdout protocol) plus functional bindings — TS/JS (workspace package), Python (local package, subprocess), PHP (local package, proc_open) — each passing the same contract fixtures with real PDFs, host callbacks staying in the host runtime, honest errors, no downloads on import.

## why

Roadmap S5: 'Functional TS/JS, PHP, Python bindings; ABI/worker; tests from real local packages and common fixtures; host callbacks; no manual CLI'. S0 proved language smokes over a render-only worker; S5 makes the transport carry the whole contract and packages the wrappers locally (registry publication stays S6+/permission-gated).

## non-goals

- No Rust core / C ABI yet (ADR-004/005 remain P; TS planner is the provisional neutral core)
- No npm/PyPI/Packagist publication (permission-gated, S8)
- No resident daemon (one worker process per job batch, per product doc)
- No postinstall/download scripts in any package

## slices

- global_gate: none

### S1 — Contract worker: framed transport over the full v0 job surface
- **Status**: done
- **Files**: `core/worker/worker.ts`, `core/worker/protocol.ts`, `core/worker/worker.spec.ts`
- **Gate**: none
- **Decisions**: protocol v0: request = one JSON job per invocation batch line-framed; response frames = length-prefixed JSON header + optional binary payload; repeat data+template callbacks CANNOT cross the transport (host-side expansion in bindings before sending renderBatch); worker never prints logs into the PDF stream
- acceptance:
  - "`bun test core/worker` exits 0: render/repeat-count/merge/inspect jobs over stdin produce framed PDF or JSON results, diagnostics carry stable codes on stderr-free framed channel, invalid job -> INVALID_INPUT frame, worker exits clean with zero orphan engines"
- shipped-in: `272123702754`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 272123702754, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g3: exit 0, 7/7 pass 18 expects (9.1s); every stdout byte framed (decodeFrame consumes all, unframed trailing throws); repeat c… — framed protocol v0: 4-byte BE header len + JSON header + payload; diagnostics inside frames never text

### S2 — TS/JS binding package (bindings/ts) over the worker
- **Status**: done
- **Files**: `bindings/ts/package.json`, `bindings/ts/test/contract.test.ts`, `bindings/ts/README.md`
- **Gate**: none
- **Decisions**: workspace-local package; ESM only; explicit enginePath, never PATH search. Delivered source files bindings/ts/src/index.ts and bindings/ts/src/client.ts are part of this slice (omitted from the Files list: the installed delendai 0.4.4 parser strips repo-relative paths containing src/ — upstream bug fixed in delendai develop, workaround here).
- acceptance:
  - "`bun test bindings/ts` exits 0: render/repeat/merge/inspect/save from the package entry produce real PDFs identical in shape to core fixtures; repeat data+template expands host-side; errors surface stable codes; no engine on import"
- shipped-in: `272123702754`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 272123702754, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g3: exit 0, 9/9 pass 13 expects (7.6s); import-inert pgrep empty; A5 width 148mm; repeat count=50 -> 50 pages; host callback se… — ESM workspace package; explicit enginePath option; never PATH search

### S3 — Python + PHP binding packages over the worker (toolbox runtimes)
- **Status**: done
- **Files**: `bindings/python/pyproject.toml`, `bindings/python/tests/test_contract.py`, `bindings/php/composer.json`, `bindings/php/tests/contract.php`, `bindings/README.md`, `tools/scripts/bindings/test-bindings.script.ts`
- **Gate**: none
- **Decisions**: Python stdlib-only subprocess client; PHP proc_open argv-array wrapper (no FFI, no composer scripts); both spawn the same bun worker; runner TS+Bun invoking host python3 and toolbox php (docker socket + path shim). Delivered sources bindings/python/src/yampdf/{__init__,client}.py and bindings/php/src/{functions.php,Client.php} belong to this slice (omitted from Files: installed delendai 0.4.4 parser strips repo-relative src/ paths — upstream bug, workaround).
- acceptance:
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0: Python (toolbox python3) and PHP (toolbox php) local packages render/repeat-count/merge/inspect real PDFs from common fixtures with stable error codes; host callbacks expand host-side; no compiler needed, no downloads on import"
- shipped-in: `272123702754`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 272123702754, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g3: exit 0, bindings ALL PASS — Python unittest 10/10 OK (host python3, stdlib only), PHP 13/13 ok (toolbox php + host docker s… — runner prefers host runtimes; PHP fallback mounts docker CLI+socket with /work path-translation shim, same daemon no DinD

## acceptance

- `bun test core/worker` exits 0: render/repeat-count/merge/inspect jobs over stdin produce framed PDF or JSON results, diagnostics carry stable codes on stderr-free framed channel, invalid job -> INVALID_INPUT frame, worker exits clean with zero orphan engines
- `bun test bindings/ts` exits 0: render/repeat/merge/inspect/save from the package entry produce real PDFs identical in shape to core fixtures; repeat data+template expands host-side; errors surface stable codes; no engine on import
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0: Python (toolbox python3) and PHP (toolbox php) local packages render/repeat-count/merge/inspect real PDFs from common fixtures with stable error codes; host callbacks expand host-side; no compiler needed, no downloads on import
