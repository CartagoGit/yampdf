---
id: x-e0cad17b
title: "Record exact public distribution and package documentation evidence before alpha"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T23:27:42.051Z
shipped-in:
  - "04b8e7d76f10e6a5ef2ad342671294b0a35ca1ee"
---

# x-e0cad17b — Record exact public distribution and package documentation evidence before alpha

## goal

Produce the reviewed alpha admission receipt from the existing public consumer matrix and exact package documentation observations through one read-only release command.

## why

x-53fc4f0a checks promotion and tagging against exact committed evidence. A maintained producer must record that receipt only after public artifacts and their documentation actually pass, so nobody has to hand-write the ledger or label a private rehearsal as public.

## non-goals

- No registry publication, deployment, lifecycle transition or package version changes from evidence recording.
- No separate package inventory or duplicated distribution dashboard.

## slices

- global_gate: none

### S1 — Validate a complete recorded public consumer matrix against the exact release and its receipts
- **Status**: done
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`
- **Gate**: type
- **Decisions**: Accept only the complete exact recorded project release, the matching ledger commit, one lane per expected channel, and unaltered consumer proof digests. Recheck ordinary package proofs against their real committed registry receipts and check the native report against the exact certified archive source and both language lanes. Keep this verification read-only.
Expose the verifier through the existing public matrix command. The recorder consumes the verified result and independently qualified package documentation.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with reproduced valid and modified reports, private evidence, missing lanes, and carried component tags. Run `bun run validate`."
- shipped-in: `02675c6bca6b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 04b8e7d76f10, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 1/1: (1) The 28 focused tests across S1/S2 passed locally; tests covered exact-tag and receipt validation, private and corrupt evidence rejection, report replay checks,…

### S2 — Record reviewed public documentation and consumer proof from exact source
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/record-alpha-distribution.script.ts`, `new:tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `new:tools/scripts/release/engine/alpha-public-documentation.service.ts`, `new:tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts`, `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `docs/versioning.md`, `releases/state.json`
- **Gate**: type
- **Decisions**: Reuse the shared live public matrix and its matching source, publication and consumer proofs. Capture each public package README or registry metadata from its ordinary public destination, link it to the exact archived package bytes and tagged language source, and verify exact expected SDK documentation and repository links. Preserve a reviewable digest for provider-specific observations.
Resolve the current pre-alpha project tag and each advertised component from the release ledger. Recompute candidate documentation digests using the same routine as the promotion gate. Record a minimal receipt with projectAlphaDistributionEvidence through a guarded atomic ledger update. Reject missing or stale input, private or incomplete matrices, wrong package metadata and empty links, and preserve earlier package receipts.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` with exact matrix and documentation observations, a private package source, a missing ecosystem, substituted hashes, partial evidence and an idempotent retry."
  - "Run `bun run validate` and check the actual current pre-alpha release without claiming alpha eligibility until every required channel is verified."
- shipped-in: `c61114dfb7e0`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 04b8e7d76f10, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 2/2: (1) The 28 focused tests across S1/S2 passed locally; tests covered substituted archives, private/wrong source metadata, missing lanes, partial/mutated reports, id… (2) Parent reports bun run validate passed on the delivered commit. A fresh public docs inspection passed PHP, Go, and .NET, failed TS exact-source-link and Java s…

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with reproduced valid and modified reports, private evidence, missing lanes, and carried component tags. Run `bun run validate`.
- Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` with exact matrix and documentation observations, a private package source, a missing ecosystem, substituted hashes, partial evidence and an idempotent retry.
- Run `bun run validate` and check the actual current pre-alpha release without claiming alpha eligibility until every required channel is verified.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":6608552,"agent":"gpt-6.2-sol","at":"2026-12-27T23:27:48.375Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-e0cad17b-all/alpha-distribution-evidence-recorder","wallMs":18939000}
