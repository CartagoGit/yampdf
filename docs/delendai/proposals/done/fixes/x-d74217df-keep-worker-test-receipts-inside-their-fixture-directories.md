---
id: x-d74217df
title: "Keep worker test receipts inside their fixture directories"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:38:11.152Z
shipped-in:
  - "6586b6564fc36d18868bfb1f5f587d5cd9d2cd5e"
---

# x-d74217df — Keep worker test receipts inside their fixture directories

## goal

Make the installed interpreter and process ownership tests work with the purpose-specific SDK worker environment.

## why

Hosted push 49224772880 at 311212da found that two Preview language file transport cases fail because YAMPDF_CAPTURE is not forwarded to the worker. The TypeScript ownership test similarly expected YAMPDF_OWNED_WORKER_INFO in a child that no longer receives it, preventing the process group, timeout and ownership assertions from observing the fixture. The test-specific environment keys do not belong in the production allowlist.

## non-goals

- Change SDK environment inheritance or the supported public options.
- Change the release scope or package versions.

## slices

- global_gate: none

### S1 — Record test reports next to each worker fixture
- **Status**: done
- **Files**: `apps/preview/tests/sdk-language-files.spec.ts`, `product/yampdf/bindings/ts/test/errors.spec.ts`
- **Gate**: type
- **Decisions**: Derive test report paths from each fixture executable so the same files can be inspected on the host and within the mounted toolbox. Continue checking both worker process identities, group ownership, timeout classification, direct legacy fallback, and generated PHP/Python transport.
- acceptance:
  - "`bun test apps/preview/tests/sdk-language-files.spec.ts --bail` proves both real language consumers without an undocumented worker environment key."
  - "`bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` with the native worker built proves the owned process lifecycle and exact timeout diagnostics."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @e50ef98
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/errors.spec.ts @e50ef98
- ledger: {"activeMs":135040,"agent":"gpt-6-luna","at":"2026-12-14T06:42:55.040Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-d74217df-S1/worker-fixture-receipts","wallMs":135040}
- shipped-in: `8fcc5cc2cf13`
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @e50ef98
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/errors.spec.ts @e50ef98
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @e50ef98
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/errors.spec.ts @e50ef98
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @e50ef98
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/errors.spec.ts @e50ef98
- review-log: approved by gpt-5.6-luna — verified at 6586b6564fc3, validate exit 0 and tests 9/57 claimed, no recorded run cited; acceptance 3/3: (1) hosted/recorded apps/preview/tests/sdk-language-files.spec.ts passed; fixture capture now derives beside fake worker without undocumented environment key (2) hosted/recorded product/yampdf/bindings/ts/test/errors.spec.ts passed with native worker lifecycle and timeout diagnostics; fixture reports derive beside execu… (3) bun run validate and bun run typecheck exited 0; certified Rust all-target evidence also passed for the delivered integration — Independent review of exact fixture-only source 8fcc5cc2cf13. Production environment allowlists are untouched; YAMPDF_CAPTURE and YAMPDF_OWNED_WORKER_INFO are no longer forwarded. Evidence includes 9/57 certified tests, validate/typecheck, and Rust all-target success. No code changes made by reviewer.

## acceptance

- `bun test apps/preview/tests/sdk-language-files.spec.ts --bail` proves both real language consumers without an undocumented worker environment key.
- `bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` with the native worker built proves the owned process lifecycle and exact timeout diagnostics.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T06:38:16.658Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-d74217df-all-G3/worker-fixture-receipts"}
