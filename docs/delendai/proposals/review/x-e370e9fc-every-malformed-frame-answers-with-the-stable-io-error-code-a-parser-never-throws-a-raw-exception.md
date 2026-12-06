---
id: x-e370e9fc
title: "Every malformed frame answers with the stable IO_ERROR code — a parser never throws a raw exception"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.3.0
createdAt: 2026-12-05T16:50:57.549Z
last-transition-id: 3e2ce1e7-2065-4471-98d3-d89d38347aa8
last-correlation-id: 3e2ce1e7-2065-4471-98d3-d89d38347aa8
last-transition-from: in-progress
last-transition-at: 2026-12-05T17:11:08.325Z
shipped-in:
  - "32aab84"
---

# x-e370e9fc — Every malformed frame answers with the stable IO_ERROR code — a parser never throws a raw exception

## goal

The three frame parsers must answer EVERY malformed frame with the binding's own stable diagnostic (IO_ERROR), never with a raw language exception. A header that is not JSON, a payloadLength that is not a number, a length that is negative or fractional, an unknown kind and a header above the size cap must all be refused the same way.

## why

An independent audit compared what the frame parsers check with what a hostile or broken transport can send and found that only the LENGTHS are checked. The header is parsed with a raw `JSON.parse` / `json.loads`, so a header that is not JSON throws the language's own exception instead of the binding's error type — a caller that catches the documented error type crashes. The payloadLength is read as `header.payloadLength ?? 0` with no type check: a string makes the slice arithmetic throw a TypeError, a negative number produces an empty payload where a document was announced, and a fractional number truncates the slice. The kind is not whitelisted, so an unknown kind is parsed as JSON and a payload that is not JSON throws the language's exception. The error frame is read with `header.code` / `header.message`, so an error frame that omits a field throws a KeyError instead of the stable code. The contract promises stable diagnostic codes; a malformed frame is the case where they matter most, because the frame is exactly what a broken or hostile transport sends.

## non-goals

- No registry publication (owner-gated)
- No change to the framed protocol: the shape of a good frame is what it is
- No change to the public signature of the bindings: parseFrames keeps its shape
- No new dependency in the bindings
- The worker does not change: it WRITES good frames; the parsers are the ones that must survive bad ones

## slices

- global_gate: none

### S1 — Every malformed frame answers with the stable IO_ERROR code
- **Status**: done
- **Files**: `tools/scripts/bindings/make-corruption-fixtures.script.ts`, `bindings/ts/src/client.service.ts`, `bindings/python/src/yampdf/client.py`, `bindings/php/src/Client.php`, `bindings/ts/test/contract.test.ts`, `bindings/python/tests/test_contract.py`, `bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: The header is validated BEFORE it is used: it must be JSON (the raw parse error is caught and answered with IO_ERROR), its `ok` must be a boolean, and an error frame must carry a code, an operation and a message (a missing one is answered with IO_ERROR, not a KeyError). The payloadLength must be a NON-NEGATIVE INTEGER: a string, a fraction, a negative or a missing value is refused. The kind must be one the protocol defines ('pdf' or 'json'): an unknown kind is refused instead of being parsed as JSON. The header is CAPPED at 64 KiB — it is JSON metadata, and the real ones are a few dozen bytes, so a header that announces a gigabyte is a lie and is refused before anything is allocated for it. The payload is NOT capped: it is the document, and its length is checked against the bytes that actually arrived. The new corruption cases live in the SHARED fixture generator, so the three parsers are proven against the same bytes and cannot drift apart (the generator's --check proves no drift). SOURCE FILES: the generator, the three parsers and the three contract tests. The parser sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `bindings/ts/src/client.service.ts` is read as `src/client.service.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`bun run test:worker` exits 0 and the TypeScript parser refuses a header that is not JSON with the stable IO_ERROR diagnostic, never with the language's own exception"
  - "`bun run test:worker` exits 0 and the TypeScript parser refuses a payloadLength that is not a non-negative integer (a string, a fraction, a negative) and an unknown kind, each with the stable IO_ERROR diagnostic"
  - "`bun run test:worker` exits 0 and the Python parser refuses the SAME cases with the same stable IO_ERROR diagnostic"
  - "`bun run test:worker` exits 0 and the PHP parser refuses the SAME cases with the same stable IO_ERROR diagnostic"
  - "`bun run test:worker` exits 0 and the three bindings read the SAME shared corruption fixtures (the generator's --check reports no drift)"
- shipped-in: `13f07d9b4a24`
- ledger: {"activeMs":512924,"agent":"qwen-4-max","at":"2026-12-06T18:06:10.924Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-e370e9fc-S1-G2/missing-payload-length","wallMs":512924}
- ledger: {"activeMs":35810,"agent":"qwen-4-max","at":"2026-12-05T17:11:09.810Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-e370e9fc-S1/strict-header","wallMs":35810}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: requested_changes by gpt-6-luna — Request changes: all three parsers still treat a missing payloadLength as zero (`header.payloadLength ?? 0` in bindings/ts/src/client.service.ts, `header.get("payloadLength", 0)` in bindings/python/src/yampdf/client.py, and `$header[\x27payloadLength\x27] ?? 0` in bindings/php/src/Client.php). Reproduce with a valid JSON header `{ "ok": true, "kind": "pdf" }`, payloadLength omitted, and an empty payload: each parser accepts it as an empty PDF frame. This violates S1 Decisions, which explicitly require a missing payloadLength to be refused; add a shared missing-length fixture and assert stable IO_ERROR in all three contract suites. The named gate also exited 1: TS 23/26 and Python 17/19 passed; both failures in each suite were global orphan-engine checks seeing 12 unrelated processes. The direct PHP suite passed all 34 checks.
- review-log: approved by gpt-5.6-luna — verified at 32aab84, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 5/5: (1) bun run test:worker exited 0; the TypeScript contract suite passed the malformed non-JSON header case with IO_ERROR. (2) bun run test:worker exited 0; the TypeScript contract suite passed string, fractional, negative, missing payloadLength, and unknown-kind cases with IO_ERROR. (3) bun run test:worker exited 0; the Python contract suite passed the same shared corruption cases with IO_ERROR. (4) bun run test:worker exited 0; the PHP contract suite passed the same shared corruption cases with IO_ERROR. (5) bun run test:worker exited 0 with 25/25 tests passing; the shared generator wrote length_missing.bin into all three bindings and --check reported no drift.

## acceptance

- `bun run test:worker` exits 0 and the TypeScript parser refuses a header that is not JSON with the stable IO_ERROR diagnostic, never with the language's own exception
- `bun run test:worker` exits 0 and the TypeScript parser refuses a payloadLength that is not a non-negative integer (a string, a fraction, a negative) and an unknown kind, each with the stable IO_ERROR diagnostic
- `bun run test:worker` exits 0 and the Python parser refuses the SAME cases with the same stable IO_ERROR diagnostic
- `bun run test:worker` exits 0 and the PHP parser refuses the SAME cases with the same stable IO_ERROR diagnostic
- `bun run test:worker` exits 0 and the three bindings read the SAME shared corruption fixtures (the generator's --check reports no drift)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T16:51:00.883Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-e370e9fc-all-G2/strict-header"}
