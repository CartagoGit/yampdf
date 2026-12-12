---
id: x-8f70915a
title: "Honor explicit worker and save paths consistently across SDKs"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:01:48.074Z
---

# x-8f70915a — Honor explicit worker and save paths consistently across SDKs

## goal

Give Python and PHP the same caller-relative worker and output path contract as the other SDKs.

## why

Audit S01–S03 are still present on current develop. Python save follows the final link before handing the path to the core. Python and PHP skip some invalid explicit overrides, pass some relative paths across a worker cwd change and omit the native Windows executable suffix in fallback discovery. Python leaves some process creation errors outside the typed contract. The previous timeout/startup implementation x-3f9ce3d7 remains valid for the covered cases.

## non-goals

- Do not duplicate the core output transaction or change signing semantics.
- Do not claim registry or architecture support from a source-only test.

## slices

- global_gate: none

### S1 — Preserve requested output entries and make worker selection authoritative
- **Status**: review
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract_codes.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: Normalize caller paths lexically before any subprocess cwd change. Use platform worker naming and fail for an invalid explicit override. Preserve ENOENT, access and other launch diagnostics through the stable SDK error type while retaining separate post-launch semantics.
- acceptance:
  - "`bun run test:worker` exercises real output destinations with live and dangling links without changing the existing core overwrite policy."
  - "`python3 -m unittest discover -s product/yampdf/bindings/python/tests` exercises relative and invalid overrides, special path components and a mocked generic launch OSError beside the real worker fixtures."
  - "`php product/yampdf/bindings/php/tests/contract.php` validates override precedence and launch path normalization."
- ledger: {"activeMs":95559,"agent":"gpt-6.2-sol","at":"2026-12-12T02:36:46.559Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-8f70915a-S1/preserve-sdk-worker-and-save-paths","wallMs":794559}
- shipped-in: `4e976595316c`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun run test:worker` exercises real output destinations with live and dangling links without changing the existing core overwrite policy.
- `python3 -m unittest discover -s product/yampdf/bindings/python/tests` exercises relative and invalid overrides, special path components and a mocked generic launch OSError beside the real worker fixtures.
- `php product/yampdf/bindings/php/tests/contract.php` validates override precedence and launch path normalization.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:01:54.693Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-8f70915a-all/work"}
