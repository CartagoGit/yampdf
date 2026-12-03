---
id: f-0f5a9c94
title: "S5: contract worker transport + functional TS/PHP/Python bindings over local packages"
kind: feat
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T05:15:23.350Z
last-transition-id: db6f6a23-1b3e-468e-945d-5a347be5f366
last-correlation-id: db6f6a23-1b3e-468e-945d-5a347be5f366
last-transition-from: ready
last-transition-at: 2026-12-03T05:15:49.552Z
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
- **Status**: review
- **Files**: `new:core/worker/worker.ts`, `new:core/worker/protocol.ts`, `new:core/worker/worker.spec.ts`
- **Gate**: none
- **Decisions**: protocol v0: request = one JSON job per invocation batch line-framed; response frames = length-prefixed JSON header + optional binary payload; repeat data+template callbacks CANNOT cross the transport (host-side expansion in bindings before sending renderBatch); worker never prints logs into the PDF stream
- acceptance:
  - "`bun test core/worker` exits 0: render/repeat-count/merge/inspect jobs over stdin produce framed PDF or JSON results, diagnostics carry stable codes on stderr-free framed channel, invalid job -> INVALID_INPUT frame, worker exits clean with zero orphan engines"
- review-state: in_review
- review-implementer: qwen-4-max

### S2 — TS/JS binding package (bindings/ts) over the worker
- **Status**: review
- **Files**: `new:bindings/ts/package.json`, `new:bindings/ts/src/index.ts`, `new:bindings/ts/src/client.ts`, `new:bindings/ts/test/contract.test.ts`, `new:bindings/ts/README.md`
- **Gate**: none
- **Decisions**: workspace-local package (file: dependency on core not needed — spawns bun core/worker/worker.ts); ESM only for now; explicit engine path option, never PATH search
- acceptance:
  - "`bun test bindings/ts` exits 0: render/repeat/merge/inspect/save from the package entry produce real PDFs identical in shape to core fixtures; repeat data+template expands host-side; errors surface stable codes; no engine on import"
- review-state: in_review
- review-implementer: qwen-4-max

### S3 — Python + PHP binding packages over the worker (toolbox runtimes)
- **Status**: review
- **Files**: `new:bindings/python/pyproject.toml`, `new:bindings/python/src/yampdf/__init__.py`, `new:bindings/python/src/yampdf/client.py`, `new:bindings/python/tests/test_contract.py`, `new:bindings/php/composer.json`, `new:bindings/php/src/functions.php`, `new:bindings/php/src/Client.php`, `new:bindings/php/tests/contract.php`, `new:bindings/README.md`, `new:tools/scripts/bindings/test-bindings.script.ts`
- **Gate**: none
- **Decisions**: Python stdlib-only subprocess client (no pip deps at runtime); PHP proc_open wrapper (no FFI requirement, no composer scripts); both spawn the same bun worker; test runner is TS+Bun per convention, invoking toolbox runtimes
- acceptance:
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0: Python (toolbox python3) and PHP (toolbox php) local packages render/repeat-count/merge/inspect real PDFs from common fixtures with stable error codes; host callbacks expand host-side; no compiler needed, no downloads on import"
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun test core/worker` exits 0: render/repeat-count/merge/inspect jobs over stdin produce framed PDF or JSON results, diagnostics carry stable codes on stderr-free framed channel, invalid job -> INVALID_INPUT frame, worker exits clean with zero orphan engines
- `bun test bindings/ts` exits 0: render/repeat/merge/inspect/save from the package entry produce real PDFs identical in shape to core fixtures; repeat data+template expands host-side; errors surface stable codes; no engine on import
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0: Python (toolbox python3) and PHP (toolbox php) local packages render/repeat-count/merge/inspect real PDFs from common fixtures with stable error codes; host callbacks expand host-side; no compiler needed, no downloads on import
