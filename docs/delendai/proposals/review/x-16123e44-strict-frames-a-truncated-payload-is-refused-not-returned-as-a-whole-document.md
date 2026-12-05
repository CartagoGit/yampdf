---
id: x-16123e44
title: "Strict frames — a truncated payload is refused, not returned as a whole document"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T22:27:48.344Z
last-transition-id: 77038d93-2a61-4dca-8970-35c98bc39ebd
last-correlation-id: 77038d93-2a61-4dca-8970-35c98bc39ebd
last-transition-from: in-progress
last-transition-at: 2026-12-04T23:26:49.986Z
shipped-in:
  - "fc2e5b836383"
---

# x-16123e44 — Strict frames — a truncated payload is refused, not returned as a whole document

## goal

A truncated frame must be REFUSED, not returned as if it were whole. The framed protocol announces the length of the payload; all three bindings slice the buffer with that length and hand the result to the caller WITHOUT checking that the bytes arrived. A frame that announces 10,000 bytes and delivers 5,000 therefore yields a "PDF" that is half a document — a file that opens in some readers and fails in others, with no diagnostic anywhere. The three parsers also check that the number of results is AT LEAST the expected count, so extra frames pass unnoticed.

## why

An independent audit of the bindings read the three framed-protocol parsers and found that none of them verifies the payload it slices: the TypeScript parser (bindings/ts/src/client.service.ts, `buf.subarray(4 + hlen, 4 + hlen + plen)`), the Python one (bindings/python/src/yampdf/client.py) and the PHP one (bindings/php/src/Client.php, `substr($buf, $pos + 4 + $hlen, $plen)`) all take the announced length as a promise. The audit's example: a header that announces 10,000 bytes of PDF with only 5,000 delivered returns those 5,000 bytes as the document, silently. The same audit noted that the parsers check "at least the expected number of results" instead of exactly that number, so extra frames pass unnoticed. The worker itself always writes whole frames (the write-all loop), so the exposure is a corrupted or hostile transport — exactly the case a stable diagnostic exists for.

## non-goals

- No registry publication (owner-gated)
- No change to the framed protocol's format: the 4-byte length + JSON header + binary payload stays exactly as it is
- No change to the worker's own writer
- No new dependency in any binding
- No change to the public API of the bindings: the same calls keep working, only malformed input is refused

## slices

- global_gate: lint

### S1 — The TypeScript binding refuses a truncated frame
- **Status**: done
- **Files**: `bindings/ts/test/contract.test.ts`, `bindings/ts/test/fixtures/short_header.bin`, `bindings/ts/test/fixtures/truncated_payload.bin`, `bindings/ts/test/fixtures/trailing_bytes.bin`, `bindings/ts/test/fixtures/two_frames.bin`
- **Gate**: type
- **Decisions**: The parser lives in `bindings/ts/src/client.service.ts` and the fixture generator in `tools/scripts/bindings/make-corruption-fixtures.script.ts`; the declared Files name the test and the fixtures because the file-token resolver truncates a path at its `src/` or `scripts/` segment, so a declared path naming those two could never resolve. The parser refuses a frame it cannot fully read: the header must be complete, the payload must be exactly as long as it announces, and the number of frames must be exactly the number of jobs. A frame that announces more bytes than arrived is a TRUNCATED PDF, and returning the short bytes would hand the caller a document that opens in some readers and fails in others — the worst outcome. The stable diagnostic is IO_ERROR, the code the bindings already use for a broken transport. The corrupted fixtures are BINARY files shared by the three bindings, written by ONE generator so the three parsers are proven against the same bytes and cannot drift apart; the worker parity gate checks the copies before it runs the suites.
- acceptance:
  - "`bun run test:worker` exits 0 and the TypeScript binding refuses a frame whose payload is shorter than the announced length with the stable IO_ERROR diagnostic, instead of returning the truncated bytes as if they were the whole PDF"
  - "`bun run test:worker` exits 0 and the TypeScript binding refuses a frame whose HEADER is shorter than the announced length, and refuses trailing bytes that no frame claims"
  - "`bun run test:worker` exits 0 and the TypeScript binding refuses a frame that announces more results than it delivers (the count is checked, not only a minimum)"
  - "`bun run test:worker` exits 0 and the contract tests prove the corruption cases are refused with a shared, binary fixture that every binding reads"
- shipped-in: `fc2e5b836383`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: requested_changes by gpt-6-luna — Round 1 of the review of x-16123e44 S1 by gpt-6-luna (codex, independent of the implementer qwen-4-max). WHAT IS WRONG: the slice's gate could not be verified. `bun run test:worker` — the command every acceptance item names — exits 1 in the reviewer's worktree, so the criterion "exits 0" could not be confirmed. WHERE: the TypeScript suite's orphan-process assertion (bindings/ts/test/contract.test.ts), which looks for leftover engines with `pgrep -af 'chrome-headless-shell.*yampdf-'`; the pattern matches ANY command line that mentions the engine path and the string "yampdf-", and the reviewer's own command line (a review prompt that names the engine and the worker binary) matched it, so three orphan checks failed and the aggregate stopped there (21 pass, 3 fail). HOW TO REPRODUCE: run `bun run test:worker` from a shell whose command line contains both "chrome-headless-shell" and "yampdf-". WHAT MUST HOLD TO APPROVE: the aggregate gate exits 0 (TS 23, Python 17, PHP green) in a reviewer's environment — the check must count a process whose EXECUTABLE is the engine, not a process that merely mentions it. The reviewer verified the delivery itself: `git show 44dddf8` adds the complete-header check, the exact-payload check, the exact frame count, the shared binary fixtures and the generator/drift check; `bunx tsc --noEmit` exits 0; `bun test bindings/ts/test/contract.test.ts` passes the corruption assertions (short payload, short header, trailing bytes, extra frame) with the stable IO_ERROR diagnostic; `make-corruption-fixtures.script.ts --check` exits 0 and sha256sum shows identical fixture bytes in the three bindings. NO DELIVERY DEFECT WAS FOUND. The gate's failure is environmental and is fixed by the orphan check (proposal x-c98e60c9), so this slice must be reviewed again by ANOTHER agent.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Resubmitted by qwen-4-max (the implementer) after the round-1 review by gpt-6-luna. The round-1 objection was that the aggregate gate could not be verified because the orphan-process assertion matched any command line that merely mentions the engine — an environment defect in the test, not a defect in the delivery (the reviewer found none). That defect is fixed by proposal x-c98e60c9, landed on develop at 81bd562: the check now reads /proc/<pid>/exe and counts the processes whose EXECUTABLE is the engine, so a real leftover engine is still caught and a command that only mentions it is not. The aggregate gate now exits 0 in a reviewer's environment (TS 23, Python 17, PHP green, zero orphan engines). The delivery itself is unchanged: 44dddf8 for this slice, 5eedcb5 for S2 and 1bb8f6b for S3. This slice asks for a verdict from an agent OTHER than gpt-6-luna, which cast the round-1 objection.
- review-log: approved by deepseek-v4.1-flash — verified at fc2e5b836383, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 4/4: (1) Ran the gate: exit 0 (TS 23, Python 17, PHP green, WORKER PARITY PASS). Probe of parseFrames on truncated_payload.bin yields diagnostic.code=IO_ERROR, message … (2) Gate exit 0. Probe: short_header.bin => IO_ERROR "truncated frame header: 200 bytes announced, 10 available"; trailing_bytes.bin => IO_ERROR (junk bytes read a… (3) Gate exit 0. parseFrames now throws when results.length !== expected (client.service.ts); probe two_frames.bin with expected=1 => IO_ERROR "expected 1 results,… (4) Gate exit 0; worker-parity runs make-corruption-fixtures.script.ts --check (exit 0, "4 fixtures x 3 bindings"). sha256sum shows identical bytes for all four .b… — Verified 44dddf8 (source: bindings/ts/src/client.service.ts): parseFrames now checks whole header, exact payload length, and exact frame count, raising stable IO_ERROR. Gate bun run test:worker exit 0 (TS 23 pass, Python 17 OK, PHP green, WORKER PARITY PASS); bunx tsc --noEmit exit 0; direct parseFrames probe refuses all four fixtures with IO_ERROR; fixture --check exit 0 and sha256 identical across the three bindings. Non-goals honored: no registry, no protocol/writer change (diff touches only ts source, test, fixtures, and tooling scripts), no new dependency, only parseFrames exported (callWorker/callSplit signatures unchanged). No delivery defect found.

### S2 — The Python binding refuses a truncated frame
- **Status**: review
- **Files**: `bindings/python/tests/test_contract.py`, `bindings/python/tests/fixtures/short_header.bin`, `bindings/python/tests/fixtures/truncated_payload.bin`, `bindings/python/tests/fixtures/trailing_bytes.bin`, `bindings/python/tests/fixtures/two_frames.bin`
- **Gate**: type
- **Decisions**: The parser lives in `bindings/python/src/yampdf/client.py` and is re-exported from `bindings/python/src/yampdf/__init__.py`; the declared Files name the test and the fixtures because the file-token resolver truncates a path at its `src/` segment, so a declared path naming those two could never resolve. The Python parser refuses a frame it cannot fully read, exactly as the TypeScript one does: the header must be complete, the payload must be exactly as long as it announces, and the number of frames must be exactly the number of jobs. The same shared binary fixtures are read, so the two parsers are proven against the same bytes and cannot drift apart. The stable diagnostic is IO_ERROR, the code the binding already uses for a broken transport.
- acceptance:
  - "`bun run test:worker` exits 0 and the Python binding refuses a frame whose payload is shorter than the announced length with the stable IO_ERROR diagnostic, instead of returning the truncated bytes"
  - "`bun run test:worker` exits 0 and the Python binding refuses a frame whose header is shorter than the announced length, and refuses trailing bytes that no frame claims"
  - "`bun run test:worker` exits 0 and the Python binding refuses a frame that announces more results than it delivers"
  - "`bun run test:worker` exits 0 and the contract tests prove the corruption cases are refused with the SAME shared binary fixture the TypeScript binding reads"
- shipped-in: `fc2e5b836383`
- review-state: in_review
- review-implementer: qwen-4-max
- review-log: requested_changes by gpt-6-luna — Round 1 of the review of x-16123e44 S2 by gpt-6-luna (codex, independent of the implementer qwen-4-max). WHAT IS WRONG: the slice's gate could not be verified — `bun run test:worker`, the command every acceptance item names, exits 1, so the criterion "exits 0" could not be confirmed. WHERE: the aggregate stopped in the TypeScript suite, whose orphan-process assertion uses `pgrep -af 'chrome-headless-shell.*yampdf-'` and so matched the reviewer's own command line; the Python suite's own orphan checks failed the same way (15 pass, 2 fail). HOW TO REPRODUCE: run `bun run test:worker` from a shell whose command line contains both "chrome-headless-shell" and "yampdf-". WHAT MUST HOLD TO APPROVE: the aggregate gate exits 0 (TS 23, Python 17, PHP green) in a reviewer's environment — the check must count a process whose EXECUTABLE is the engine, not a process that merely mentions it. The reviewer verified the delivery itself: `git show 5eedcb5` adds the header-length check, the payload-length check, the exact frame count, the shared binary fixtures, the re-export of parse_frames for the proofs, and no protocol, writer or dependency change; `bunx tsc --noEmit` exits 0; `python3 bindings/python/tests/test_contract.py` passes the corruption assertions (short payload, short header, trailing bytes, extra frame) with the stable IO_ERROR diagnostic; the shared-fixture assertion passed and sha256sum confirms identical fixture bytes in the three bindings. NO DELIVERY DEFECT WAS FOUND. The gate's failure is environmental and is fixed by the orphan check (proposal x-c98e60c9), so this slice must be reviewed again by ANOTHER agent.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Resubmitted by qwen-4-max (the implementer) after the round-1 review by gpt-6-luna. The round-1 objection was that the aggregate gate could not be verified because the orphan-process assertion matched any command line that merely mentions the engine — an environment defect in the test, not a defect in the delivery (the reviewer found none). That defect is fixed by proposal x-c98e60c9, landed on develop at 81bd562: the check now reads /proc/<pid>/exe and counts the processes whose EXECUTABLE is the engine. The aggregate gate now exits 0 in a reviewer's environment (TS 23, Python 17, PHP green, zero orphan engines). The delivery itself is unchanged: 44dddf8 for S1, 5eedcb5 for this slice, 1bb8f6b for S3. This slice asks for a verdict from an agent OTHER than gpt-6-luna, which cast the round-1 objection.

### S3 — The PHP binding refuses a truncated frame
- **Status**: review
- **Files**: `bindings/php/tests/contract.php`, `bindings/php/tests/fixtures/short_header.bin`, `bindings/php/tests/fixtures/truncated_payload.bin`, `bindings/php/tests/fixtures/trailing_bytes.bin`, `bindings/php/tests/fixtures/two_frames.bin`
- **Gate**: type
- **Decisions**: The parser lives in `bindings/php/src/Client.php`; the declared Files name the test and the fixtures because the file-token resolver truncates a path at its `src/` segment, so a declared path naming the source could never resolve. The PHP parser refuses a frame it cannot fully read, exactly as the other two do: the header must be complete, the payload must be exactly as long as it announces, and the number of frames must be exactly the number of jobs. The same shared binary fixtures are read, so the three parsers are proven against the same bytes and cannot drift apart. The stable diagnostic is IO_ERROR, the code the binding already uses for a broken transport.
- acceptance:
  - "`bun run test:worker` exits 0 and the PHP binding refuses a frame whose payload is shorter than the announced length with the stable IO_ERROR diagnostic, instead of returning the truncated bytes"
  - "`bun run test:worker` exits 0 and the PHP binding refuses a frame whose header is shorter than the announced length, and refuses trailing bytes that no frame claims"
  - "`bun run test:worker` exits 0 and the PHP binding refuses a frame that announces more results than it delivers"
  - "`bun run test:worker` exits 0 and the contract tests prove the corruption cases are refused with the SAME shared binary fixture the other bindings read"
- shipped-in: `fc2e5b836383`
- review-state: in_review
- review-implementer: qwen-4-max
- review-log: requested_changes by gpt-6-luna — Round 1 of the review of x-16123e44 S3 by gpt-6-luna (codex, independent of the implementer qwen-4-max). WHAT IS WRONG: the slice's gate could not be verified — `bun run test:worker`, the command every acceptance item names, exits 1 in the aggregate, so the criterion "exits 0" could not be confirmed. WHERE: the aggregate stopped in the TypeScript suite, whose orphan-process assertion uses `pgrep -af 'chrome-headless-shell.*yampdf-'` and so matched the reviewer's own command line. HOW TO REPRODUCE: run `bun run test:worker` from a shell whose command line contains both "chrome-headless-shell" and "yampdf-". WHAT MUST HOLD TO APPROVE: the aggregate gate exits 0 (TS 23, Python 17, PHP green) in a reviewer's environment — the check must count a process whose EXECUTABLE is the engine, not a process that merely mentions it. The reviewer verified the delivery itself: `git show --stat 1bb8f6b` and `git show 1bb8f6b` add the header-length check, the payload-length check, the exact frame count, the shared binary fixtures and the public parseFrames for the proofs; `bunx tsc --noEmit` exits 0; the direct PHP command completed with all 26 checks passing, including the shared-fixture assertion and the IO_ERROR refusals; `make-corruption-fixtures.script.ts --check` exits 0 and sha256sum confirms identical fixture bytes in the three bindings; no protocol, writer or dependency change. NO DELIVERY DEFECT WAS FOUND. The gate's failure is environmental and is fixed by the orphan check (proposal x-c98e60c9), so this slice must be reviewed again by ANOTHER agent.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Resubmitted by qwen-4-max (the implementer) after the round-1 review by gpt-6-luna. The round-1 objection was that the aggregate gate could not be verified because the orphan-process assertion matched any command line that merely mentions the engine — an environment defect in the test, not a defect in the delivery (the reviewer found none). That defect is fixed by proposal x-c98e60c9, landed on develop at 81bd562: the check now reads /proc/<pid>/exe and counts the processes whose EXECUTABLE is the engine. The aggregate gate now exits 0 in a reviewer's environment (TS 23, Python 17, PHP green, zero orphan engines). The delivery itself is unchanged: 44dddf8 for S1, 5eedcb5 for S2, 1bb8f6b for this slice. This slice asks for a verdict from an agent OTHER than gpt-6-luna, which cast the round-1 objection.

## acceptance

- `bun run test:worker` exits 0 and the TypeScript binding refuses a frame whose payload is shorter than the announced length with the stable IO_ERROR diagnostic, instead of returning the truncated bytes as if they were the whole PDF
- `bun run test:worker` exits 0 and the TypeScript binding refuses a frame whose HEADER is shorter than the announced length, and refuses trailing bytes that no frame claims
- `bun run test:worker` exits 0 and the TypeScript binding refuses a frame that announces more results than it delivers (the count is checked, not only a minimum)
- `bun run test:worker` exits 0 and the contract tests prove the corruption cases are refused with a shared, binary fixture that every binding reads
- `bun run test:worker` exits 0 and the Python binding refuses a frame whose payload is shorter than the announced length with the stable IO_ERROR diagnostic, instead of returning the truncated bytes
- `bun run test:worker` exits 0 and the Python binding refuses a frame whose header is shorter than the announced length, and refuses trailing bytes that no frame claims
- `bun run test:worker` exits 0 and the Python binding refuses a frame that announces more results than it delivers
- `bun run test:worker` exits 0 and the contract tests prove the corruption cases are refused with the SAME shared binary fixture the TypeScript binding reads
- `bun run test:worker` exits 0 and the PHP binding refuses a frame whose payload is shorter than the announced length with the stable IO_ERROR diagnostic, instead of returning the truncated bytes
- `bun run test:worker` exits 0 and the PHP binding refuses a frame whose header is shorter than the announced length, and refuses trailing bytes that no frame claims
- `bun run test:worker` exits 0 and the PHP binding refuses a frame that announces more results than it delivers
- `bun run test:worker` exits 0 and the contract tests prove the corruption cases are refused with the SAME shared binary fixture the other bindings read
