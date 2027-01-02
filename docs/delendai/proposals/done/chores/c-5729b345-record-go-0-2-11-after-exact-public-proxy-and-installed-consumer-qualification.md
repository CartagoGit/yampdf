---
id: c-5729b345
title: "Record Go 0.2.11 after exact public proxy and installed consumer qualification"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:32:39.766Z
shipped-in:
  - "a987a28ace3955ad9c3eed3cf6388d28a4ec609e"
---

# c-5729b345 — Record Go 0.2.11 after exact public proxy and installed consumer qualification

## goal

Record a verified public receipt for the independently released Go module from YamPdf 0.47.0 after the ordinary public consumer passes.

## why

The ordinary Go resolver now finds the exact new nested module tag. The distribution matrix requires authenticated module and consumer evidence before exposing its new public install command.

## non-goals

- No new tags, package uploads, or claims for other registries.

## slices

- global_gate: none

### S1 — Record the exact public Go module and cold and warm PDF proof
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/go-public-0.2.11.md`
- **Gate**: none
- **Decisions**: Use the measured Go consumer with the exact certified promotion, checked Go checksums and pinned managed worker. Wait for the Git release ledger to land before recording public evidence.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-go.script.ts --version=0.2.11 --commit=8024d9e695b02b48be229be98fc05bcc8e4b5be9 --promotion=90 --public-proof=CHECKPOINT_JSON --record` and preserve existing receipts."
  - "Run `bun run validate` and verify the resulting ordinary Go installation in the public matrix."
- shipped-in: `02bae9597e19`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at a987a28ace39, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 2/2: (1) Criterion 1: Public Go module v0.2.11 matches the nested tag, 26090 archive bytes, SHA256 e2a8b76991889f2411e253ac267c5840b541e6cc9a98570ddfb0f49e2f7444d0, and… (2) Criterion 2: Go recorder tests and validate passed, while public-matrix validation confirms preserved receipts and exact ordinary installation evidence. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun tools/scripts/release/engine/record-go.script.ts --version=0.2.11 --commit=8024d9e695b02b48be229be98fc05bcc8e4b5be9 --promotion=90 --public-proof=CHECKPOINT_JSON --record` and preserve existing receipts.
- Run `bun run validate` and verify the resulting ordinary Go installation in the public matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":348774,"agent":"gpt-6.2-sol","at":"2026-12-28T01:32:47.226Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-5729b345-all/record-go-0-2-11-public-consumer","wallMs":348774}
