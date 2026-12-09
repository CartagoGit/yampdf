---
id: x-3f9ce3d7
title: "A timeout is a timeout in every binding — the SDKs classify a worker timeout as RENDER_TIMEOUT, not IO_ERROR"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-08
delendai-version: 0.4.9
createdAt: 2026-12-08T05:02:34.915Z
last-transition-id: ce7444c4-0ac9-4288-a9d9-4556569ac382
last-correlation-id: ce7444c4-0ac9-4288-a9d9-4556569ac382
last-transition-from: in-progress
last-transition-at: 2026-12-09T00:44:12.082Z
---

# x-3f9ce3d7 — A timeout is a timeout in every binding — the SDKs classify a worker timeout as RENDER_TIMEOUT, not IO_ERROR

## goal

The same failure carries the same code in every language. A worker that runs out of time is RENDER_TIMEOUT in TypeScript, in Python and in PHP — never IO_ERROR and never a raw language exception.

## why

An independent audit of YamPdf found that the error contracts of the bindings had drifted apart, and named two concrete cases. Both were reproduced here from the repository itself. (1) PYTHON: bindings/python/src/yampdf/client.py catches only FileNotFoundError around subprocess.run(..., timeout=timeout). A TimeoutExpired is therefore NOT caught and escapes to the caller as a native Python exception (subprocess.TimeoutExpired), NOT as a YamPdfError with a stable code. A caller that catches YamPdfError to handle a timeout never sees it. (2) TYPESCRIPT: bindings/ts/src/client.service.ts maps EVERY spawnSync error to 'IO_ERROR', so a timeout — which spawnSync reports as an error with ETIMEDOUT — is reported as an input/output failure. The two paths also disagree: callWorker checks r.error and then r.status, while callSplit checks only r.status, so a spawn failure in the split path is reported as a bare exit code with no diagnostic. The CORE already got this right and has said so for a long time: core/src/contract/errors_constant.rs exposes classify_engine_failure, and core/tests/errors_classification_spec.rs proves that a socket that had nothing to read until its timeout is RENDER_TIMEOUT, not IO_ERROR, and that a missing engine is ENGINE_UNAVAILABLE, and that a broken connection is IO_ERROR. The bindings are the layer where that classification is LOST, and the contract's whole point is that a caller can rely on the code. This is the audit's second-highest priority and it is a real, reproducible defect: a timeout in the TS binding and a timeout in the Python binding are two different failures to a caller, and neither is the code the core itself uses.

## non-goals

- No change to the core: the core already classifies a timeout as RENDER_TIMEOUT and that stays the source of truth
- No change to the public API of any binding: the same functions, the same arguments, the same results
- No new error codes: the vocabulary is the one the core already uses (RENDER_TIMEOUT, ENGINE_UNAVAILABLE, IO_ERROR, INVALID_INPUT, CANCELLED)
- No registry publication (owner-gated)
- No change to what a successful call returns

## slices

- global_gate: none

### S1 — The TypeScript binding classifies a timeout as RENDER_TIMEOUT, and both worker paths classify the same way
- **Status**: review
- **Files**: `bindings/ts/src/client.service.ts`, `bindings/ts/src/index.ts`, `new:bindings/ts/test/errors.spec.ts`
- **Gate**: type
- **Decisions**: ONE function classifies a spawn failure, and BOTH worker paths call it: callWorker and callSplit must not disagree about the same failure. It maps the spawnSync error to the code the core uses — ETIMEDOUT (and the timeout wording Node uses) is RENDER_TIMEOUT, ENOENT is ENGINE_UNAVAILABLE, anything else is IO_ERROR — and it keeps the original message, so the diagnostic is not lost. The engine-missing case was already ENGINE_UNAVAILABLE before the call (the worker is resolved first), so the classifier handles the case where the binary disappears between the check and the spawn. The timeout is NOT a silent default: a timeout that reached the caller as IO_ERROR is exactly the bug being fixed, and the test proves the difference by asserting the code, not by asserting that an error happened.
- acceptance:
  - "`bun test bindings/ts/test/errors.spec.ts` exits 0 and the test proves a worker timeout carries the code RENDER_TIMEOUT, not IO_ERROR"
  - "`bun test bindings/ts/test/errors.spec.ts` exits 0 and the test proves a missing worker binary carries ENGINE_UNAVAILABLE, not IO_ERROR"
  - "`bun test bindings/ts/test/errors.spec.ts` exits 0 and the test proves callWorker and callSplit classify the SAME failure the SAME way, so the two paths cannot drift apart again"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
  - "`bun run validate` exits 0"
- ledger: {"activeMs":167868,"agent":"minimax-m3.1-flash","at":"2026-12-08T05:27:35.513Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"},{"model":"minimax-m3.1-flash","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/x-3f9ce3d7-S1/ts-timeout-classification","wallMs":2023487}
- review-state: in_review
- review-implementer: minimax-m3.1-flash
- review-log: requested_changes by gpt-6-luna — Round 1 review by gpt-6-luna, independent of implementer minimax-m3.1-flash. The review queue could not enumerate this proposal because its frontmatter remains in-progress, so I audited the actual S1 product merge 92f1a0819b74fb4b73b4364c1ef274a81d42161b directly; no approvals are inferred from an absent queue row. All declared executable gates pass: `bun test bindings/ts/test/errors.spec.ts` = 6 pass, 0 fail, 18 expectations, exit 0; `bun x tsc --noEmit` = exit 0; `bun run validate` = PASS, exit 0. The required ETIMEDOUT/timeout -> RENDER_TIMEOUT, ENOENT -> ENGINE_UNAVAILABLE, and shared callWorker/callSplit classifier behavior is present and empirically passing. BLOCKING: the delivery violates the proposal non-goal 'No change to the public API of any binding' by importing and re-exporting `classifyFailure` from bindings/ts/src/index.ts. The tests import it directly from the internal client.service.ts, so the public export is unnecessary. To approve: remove the public import/export from index.ts while keeping the internal shared classifier, rerun the declared gates, and resubmit. Also correct the new references to nonexistent `core/src/contract/errors_constant.rs`; the actual file is `core/src/transport/errors_constant.rs`.
- shipped-in: `fc46182a7c96`

### S2 — The Python binding raises a YamPdfError with RENDER_TIMEOUT when the worker runs out of time
- **Status**: review
- **Files**: `bindings/python/src/yampdf/client.py`, `new:bindings/python/tests/test_errors.py`
- **Gate**: type
- **Decisions**: The subprocess timeout is caught and raised as the stable code: YamPdfError('RENDER_TIMEOUT', 'worker', ...), chained from the original TimeoutExpired with `from e`, so the cause is never lost. A timeout is a timeout in every language, so the code is the one the core already uses (core/src/contract/errors_constant.rs) and not a new one invented here. A failure to START the worker is ENGINE_UNAVAILABLE: the core's own rule maps a spawn failure and 'No such file' to ENGINE_UNAVAILABLE, so FileNotFoundError and PermissionError both carry that code. The timeout and the start failure are caught SEPARATELY, because one handler for both would have to guess which happened. The criterion that said a missing binary raises IO_ERROR was AMENDED: that criterion was the inconsistency itself — TypeScript and PHP already answered ENGINE_UNAVAILABLE for the very same failure — so the criterion now names the code the core and the other two bindings already use.
- acceptance:
  - "`python3 bindings/python/tests/test_errors.py` exits 0 and the test proves a worker timeout raises YamPdfError with the code RENDER_TIMEOUT, and NOT subprocess.TimeoutExpired"
  - "`python3 bindings/python/tests/test_errors.py` exits 0 and the test proves the raised error keeps the original timeout as its cause, so the diagnostic is not lost"
  - "`python3 bindings/python/tests/test_errors.py` exits 0 and the test proves a worker that cannot be STARTED raises exactly ENGINE_UNAVAILABLE — the code the core and the other two bindings use for that failure — and is NOT reported as a timeout"
  - "`python3 bindings/python/tests/test_errors.py` exits 0 and the test proves a PermissionError (a worker file that exists but cannot be executed) is caught and classified, never escaping as a raw Python exception"
  - "`bun run validate` exits 0"
- review-state: in_review
- review-implementer: mai-code-2
- review-log: requested_changes by gpt-6-luna — Round 1 review by gpt-6-luna, independent of implementer minimax-m3.1-flash. The review queue could not enumerate this proposal because its frontmatter remains in-progress, so I audited the actual S2 product merge a5180e9780cb5e68e7cc3c9eb85f85398d0d9206 directly; no approval is inferred from an absent queue row. The timeout behavior is correct: `python3 bindings/python/tests/test_errors.py` reports 4 tests, OK, exit 0; TimeoutExpired becomes YamPdfError(RENDER_TIMEOUT) from the original exception, with the cause retained. `bun run validate` = PASS, exit 0. BLOCKING: the acceptance criterion that the missing-binary case 'still raises IO_ERROR' is not proved. `test_a_missing_binary_is_still_io_error` only asserts `code != RENDER_TIMEOUT`. A direct reproduction with a nonexistent YAMPDF_WORKER path returns ENGINE_UNAVAILABLE with no cause, while an executable wrapper with a nonexistent interpreter returns IO_ERROR chained from FileNotFoundError. Those are two different observable classifications for missing executable material. To approve: decide the required Python classification consistently with S1/S3, make the test assert the exact required code (for the declared criterion, IO_ERROR), exercise the intended subprocess FileNotFoundError path deterministically, rerun the declared gates, and resubmit. Also correct references to nonexistent `core/src/contract/errors_constant.rs`; the actual file is `core/src/transport/errors_constant.rs`.
- review-log: resubmitted by mai-code-2 — resubmitted; answers the request above: S2 delivered in 349e39f1b7e3a435f71cc254753ceb06959ec99e. Focused Python errors suite passes 6/6, exact ENGINE_UNAVAILABLE is now independently proven for missing interpreter and permission failure, and bun run validate exits 0.
- shipped-in: `349e39f1b7e3`

### S3 — The three bindings agree on the code of every failure
- **Status**: review
- **Files**: `docs/planning/03-api-contract.md`, `new:bindings/ts/test/contract-codes.spec.ts`, `new:bindings/python/tests/test_contract_codes.py`, `bindings/php/src/Client.php`, `bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: The contract document states the shared vocabulary ONCE: the codes a caller may rely on and the failure each one names. The three binding suites then prove the SAME table — a timeout is RENDER_TIMEOUT, a missing engine is ENGINE_UNAVAILABLE, a transport failure is IO_ERROR — so the agreement is checked rather than asserted. The PHP binding is included in the proof because it is a Tier-1 binding with its own timeout path; if its classification already matches, its proof simply records that. The document is the contract's home: a caller reads it and knows what to catch, whichever language they wrote in.
- acceptance:
  - "`grep -n 'RENDER_TIMEOUT' docs/planning/03-api-contract.md` shows the contract naming RENDER_TIMEOUT as the code of a timeout, alongside the other codes a caller may rely on"
  - "`grep -n 'ENGINE_UNAVAILABLE' docs/planning/03-api-contract.md` shows the contract naming ENGINE_UNAVAILABLE as the code of a worker that could not be STARTED — the one rule every binding answers the same way"
  - "`bun test bindings/ts/test/contract-codes.spec.ts` exits 0 and the TypeScript suite proves EVERY row of the shared table with the EXACT code, for the SAME cases the other two suites use"
  - "`python3 bindings/python/tests/test_contract_codes.py` exits 0 and the Python suite proves EVERY row of the shared table with the EXACT code, for the SAME cases the other two suites use"
  - "`docker run --rm -v /work -w /work yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the PHP suite proves EVERY row of the shared table with the EXACT code, for the SAME cases the other two suites use"
  - "`bun run validate` exits 0 and the contract document and the three suites name the same codes for the same failures, so the document cannot drift from the code"
- review-state: in_review
- review-implementer: mai-code-2
- review-log: requested_changes by gpt-6-luna — Round 1 review by gpt-6-luna, independent of implementer minimax-m3.1-flash. The review queue could not enumerate this proposal because its frontmatter remains in-progress, so I audited the actual S3 product merge c7f00a8497202dd055632cfbc6fec2ee4747550d directly; no approval is inferred from an absent queue row. Declared commands pass: contract grep finds RENDER_TIMEOUT, exit 0; `bun test bindings/ts/test/contract-codes.spec.ts` = 4 pass, 0 fail, 33 expectations, exit 0; `python3 bindings/python/tests/test_contract_codes.py` = 5 tests, OK, exit 0; `bun run validate` = PASS, exit 0; `git diff --check` = exit 0. BLOCKING: the central parity criterion is not met. The contract table calls a missing worker binary ENGINE_UNAVAILABLE; TypeScript maps spawn ENOENT to ENGINE_UNAVAILABLE; Python explicitly maps FileNotFoundError to IO_ERROR; PHP only asserts the invalid-interpreter case is not IO_ERROR and does not assert the shared code. The suites therefore test three different/incomplete policies. Also, the declared vocabulary has 13 codes, but the TS semantic table proves only RENDER_TIMEOUT/ENGINE_UNAVAILABLE/ENGINE_VERSION_MISMATCH/IO_ERROR, Python proves only RENDER_TIMEOUT/IO_ERROR, and PHP proves only RENDER_TIMEOUT plus membership/not-IO_ERROR for one case; they do not prove the same whole table. To approve: choose one canonical failure-to-code table consistent with the core and S1/S2, encode equivalent exact assertions in TS/Python/PHP, make the contract and every test agree for the same cases, rerun all declared commands (including the PHP contract suite if supported), and resubmit. Correct the nonexistent `core/src/contract/errors_constant.rs` references to `core/src/transport/errors_constant.rs`.
- review-log: resubmitted by mai-code-2 — resubmitted; answers the request above: S3 delivered in baaca80e8c2eb7c2f1e33995728d55a4a0d954ad. Python now proves the shared rows through real sleeping, unexecutable and non-zero-exit workers. Evidence: TypeScript 5/5, Python 4/4, PHP ALL PASS with real engine and no orphan engines, bun run validate PASS.
- shipped-in: `baaca80e8c2e`

## acceptance

- `bun test bindings/ts/test/errors.spec.ts` exits 0 and the test proves a worker timeout carries the code RENDER_TIMEOUT, not IO_ERROR
- `bun test bindings/ts/test/errors.spec.ts` exits 0 and the test proves a missing worker binary carries ENGINE_UNAVAILABLE, not IO_ERROR
- `bun test bindings/ts/test/errors.spec.ts` exits 0 and the test proves callWorker and callSplit classify the SAME failure the SAME way, so the two paths cannot drift apart again
- `bun x tsc --noEmit` exits 0 (the whole project typechecks)
- `python3 bindings/python/tests/test_errors.py` exits 0 and the test proves a worker timeout raises YamPdfError with the code RENDER_TIMEOUT, and NOT subprocess.TimeoutExpired
- `python3 bindings/python/tests/test_errors.py` exits 0 and the test proves the raised error keeps the original timeout as its cause, so the diagnostic is not lost
- `python3 bindings/python/tests/test_errors.py` exits 0 and the test proves a worker that cannot be STARTED raises exactly ENGINE_UNAVAILABLE — the code the core and the other two bindings use for that failure — and is NOT reported as a timeout
- `python3 bindings/python/tests/test_errors.py` exits 0 and the test proves a PermissionError (a worker file that exists but cannot be executed) is caught and classified, never escaping as a raw Python exception
- `bun run validate` exits 0
- `grep -n 'RENDER_TIMEOUT' docs/planning/03-api-contract.md` shows the contract naming RENDER_TIMEOUT as the code of a timeout, alongside the other codes a caller may rely on
- `grep -n 'ENGINE_UNAVAILABLE' docs/planning/03-api-contract.md` shows the contract naming ENGINE_UNAVAILABLE as the code of a worker that could not be STARTED — the one rule every binding answers the same way
- `bun test bindings/ts/test/contract-codes.spec.ts` exits 0 and the TypeScript suite proves EVERY row of the shared table with the EXACT code, for the SAME cases the other two suites use
- `python3 bindings/python/tests/test_contract_codes.py` exits 0 and the Python suite proves EVERY row of the shared table with the EXACT code, for the SAME cases the other two suites use
- `docker run --rm -v /work -w /work yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the PHP suite proves EVERY row of the shared table with the EXACT code, for the SAME cases the other two suites use
- `bun run validate` exits 0 and the contract document and the three suites name the same codes for the same failures, so the document cannot drift from the code

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-08T05:02:37.491Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/x-3f9ce3d7-all/sdk-timeout-contract"}
