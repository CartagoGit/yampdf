---
id: x-d74217df
title: "Keep worker test receipts inside their fixture directories"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:38:11.152Z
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
- **Status**: review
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
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/sdk-language-files.spec.ts @e50ef98
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/errors.spec.ts @e50ef98

## acceptance

- `bun test apps/preview/tests/sdk-language-files.spec.ts --bail` proves both real language consumers without an undocumented worker environment key.
- `bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` with the native worker built proves the owned process lifecycle and exact timeout diagnostics.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T06:38:16.658Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-d74217df-all-G3/worker-fixture-receipts"}
