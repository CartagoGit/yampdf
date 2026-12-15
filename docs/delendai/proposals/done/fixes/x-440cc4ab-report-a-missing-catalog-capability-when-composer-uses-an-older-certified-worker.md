---
id: x-440cc4ab
title: "Report a missing catalog capability when Composer uses an older certified worker"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T09:02:03.804Z
shipped-in:
  - "81469b09af44167c1c91a0f585f9b05ae83d79fd"
---

# x-440cc4ab — Report a missing catalog capability when Composer uses an older certified worker

## goal

Keep ordinary PHP inspection compatible with the Composer package's admitted older worker and explicitly report unsupported catalog inspection when an opted-in result contains no catalog.

## why

The SHA-256 verified core 0.11.2 currently pinned by Composer returned a successful legacy response both with and without includeCatalog. The caller opted in but receives no catalog and no diagnostic. The new core returns it. Composer adoption must still follow a certified release.

## non-goals

- Download or pin an uncertified native worker.
- Publish to Packagist or change ordinary inspection JSON.
- Duplicate the core's catalog schema or add a new diagnostic code.

## slices

- global_gate: none

### S1 — Detect unsupported catalog results and prove legacy compatibility
- **Status**: done
- **Files**: `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/php/README.md`
- **Gate**: none
- **Decisions**: Use the existing UNSUPPORTED_CAPABILITY code if the explicitly requested catalog is absent. Share the existing worker execution and pass the result unchanged for ordinary inspect and real catalog responses.
- acceptance:
  - "`php product/yampdf/bindings/php/tests/contract.php` in the project toolbox verifies a worker returning only legacy fields: ordinary inspect succeeds, opted-in inspect raises the existing UNSUPPORTED_CAPABILITY diagnostic with worker upgrade guidance. A catalog-capable real worker still returns the catalog normally."
  - "Use the certified old Composer worker and the exact local candidate worker for distinct replay, then run `delendai validate`. No global installation and no external publication."
- ledger: {"activeMs":92092,"agent":"gpt-6-luna","at":"2026-12-15T09:06:47.092Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-440cc4ab-S1/php-catalog-adopted-worker-guard","wallMs":92092}
- shipped-in: `422368d86641`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 81469b09af44, validate exit 0 and tests 41/41 claimed, no recorded run cited; acceptance 2/2: (1) Inspected the 81469b09 first-parent PHP diff and contract.php: ordinary inspect returns the legacy result unchanged; explicit catalog on a legacy-only response… (2) Rehashed both retained workers to fa79ace568f9a4b3479f01048dac0f8c844be36b7396b10aa925791725bfca6b and 13dade909b271719c491f0381321d1d2c375b7f2e1f5b1fd8bb29f95… — No material findings. The retained literal PHP contract receipt has 186 ok checks / ALL PASS and was audited, not independently rerun; no new PHP or Docker replay was attempted. The stale Node first-probe log is a JSON object-property-order false negative; its retained corrected structural proof passes.

## acceptance

- `php product/yampdf/bindings/php/tests/contract.php` in the project toolbox verifies a worker returning only legacy fields: ordinary inspect succeeds, opted-in inspect raises the existing UNSUPPORTED_CAPABILITY diagnostic with worker upgrade guidance. A catalog-capable real worker still returns the catalog normally.
- Use the certified old Composer worker and the exact local candidate worker for distinct replay, then run `delendai validate`. No global installation and no external publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T09:02:10.130Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-440cc4ab-all-G2/php-catalog-adopted-worker-guard"}
