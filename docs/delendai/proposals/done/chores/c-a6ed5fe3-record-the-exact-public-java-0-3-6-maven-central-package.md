---
id: c-a6ed5fe3
title: "Record the exact public Java 0.3.6 Maven Central package"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:05:09.135Z
shipped-in:
  - "c5df6516058ede0f1e1ca37edacecd4ea1ad305f"
---

# c-a6ed5fe3 — Record the exact public Java 0.3.6 Maven Central package

## goal

Verify and record the ordinary public Maven install from the certified YamPdf 0.47.0 promotion.

## why

Maven Central accepted the signed candidate and now serves all four certified files. The hosted consumer qualification and exact publication receipt must land before the public distribution matrix advances.

## non-goals

- No registry upload, artifact changes, or lifecycle transition from evidence recording.

## slices

- global_gate: none

### S1 — Record exact public archive and installed Java PDF evidence
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/maven-public-0.3.6.md`, `tools/scripts/release/engine/record-maven.script.ts`
- **Gate**: none
- **Decisions**: Use byte-identical public releases, same-source candidate and a completed protected workflow with a matching public Maven consumer receipt.
- acceptance:
  - "Run `bun run release:record:maven --candidate=DIR --tag=java/v0.3.6 --promotion=90 --workflow-promotion=90 --run=52202729799 --attempt=3 --record` after exact signed public package and isolated cold and warm proof."
  - "Run `bun run validate`."
- shipped-in: `0da4151ddc71`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c5df6516058e, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 2/2: (1) Criterion 1: Maven Central 0.3.6 has four exact JAR and POM SHA256 values, matching JAR workers, and successful workflow 52202729799 attempt 3 with cold and wa… (2) Criterion 2: Maven and 64-release tests passed, validate passed, and ledger comparison preserved prior publication receipts and independent public files. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun run release:record:maven --candidate=DIR --tag=java/v0.3.6 --promotion=90 --workflow-promotion=90 --run=52202729799 --attempt=3 --record` after exact signed public package and isolated cold and warm proof.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":352087,"agent":"gpt-6.2-sol","at":"2026-12-28T02:05:16.913Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-a6ed5fe3-all/maven-public-record","wallMs":1067087}
