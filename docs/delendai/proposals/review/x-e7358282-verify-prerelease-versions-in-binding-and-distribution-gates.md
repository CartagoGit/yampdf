---
id: x-e7358282
title: "Verify prerelease versions in binding and distribution gates"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T23:12:20.709Z
---

# x-e7358282 — Verify prerelease versions in binding and distribution gates

## goal

Certify the exact alpha candidate through the native and SDK versions exposed to users and preserve verified prerelease versions in package and benchmark gates.

## why

GitHub run 49668898311 failed two TypeScript assertions because the native worker and C ABI returned the expected 0.13.0-alpha.1 value. The next Python and PHP contract steps also contain stable-only assertions. The Java archive smoke and PHP benchmark admission separately reject legitimate prerelease project metadata before checking its other provenance.

## non-goals

- Weaken package, worker hash, tag, or archive identity checks.
- Change announced versions, adopted worker pins, publication permissions, or deploy.

## slices

- global_gate: none

### S1 — Use the exact binding compatibility identity through release preflight
- **Status**: review
- **Files**: `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/tests/contract.php`, `tools/scripts/package/java-archive-smoke.script.ts`, `tools/scripts/benchmark/run.script.ts`
- **Gate**: none
- **Decisions**: Compare reported versions with the generated release compatibility manifest and native core identity. Reuse the canonical Release Engine parser for version syntax gates while retaining exact receipt, tag and integrity checks.
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts --timeout 60000` with the native worker and C ABI from the exact alpha source, `python3 product/yampdf/bindings/python/tests/test_contract.py`, and `bun run test:worker` in the project toolchain with the pinned browser. Report exact binding, adopted core and FFI versions."
  - "Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests --bail`, and the focused package/benchmark suites. The gates must accept the prepared alpha identity while still enforcing independent worker and registry provenance."
- ledger: {"activeMs":334852,"agent":"gpt-6.2-sol","at":"2026-12-15T23:22:41.852Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e7358282-S1/verify-prerelease-versions-in-binding-and","wallMs":334852}
- shipped-in: `bb26551b2bba`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test product/yampdf/bindings/ts --timeout 60000` with the native worker and C ABI from the exact alpha source, `python3 product/yampdf/bindings/python/tests/test_contract.py`, and `bun run test:worker` in the project toolchain with the pinned browser. Report exact binding, adopted core and FFI versions.
- Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests --bail`, and the focused package/benchmark suites. The gates must accept the prepared alpha identity while still enforcing independent worker and registry provenance.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T23:12:26.289Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e7358282-all/work"}
