---
id: x-560feee2
title: "Reject absent or duplicate Java frame status without changing payload behavior"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T04:49:05.707Z
---

# x-560feee2 — Reject absent or duplicate Java frame status without changing payload behavior

## goal

Make WorkerTransportService require exactly one boolean ok property in every response header.

## why

Current parseHeader starts ok=false and accepts repeated JSON properties. Existing YamPdfClientTest already exercises diagnostic, truncation, timeout and payload validation, so the narrow change is parser presence/duplicate detection plus two synthetic header fixtures. Historical review and source provenance: {"proposalId": "x-61aac2c3", "historicalProposalBlob": "e91e367816ef766fb8a2f41115718217485a8a70", "derivedFrom": "x-61aac2c3-proposal.json", "observedCurrentCommit": "82e5732f1"}. Retain archived evidence until resolved: refs/retired/fix/gpt-6.2-sol/f-e129f55e-all-G4/scope-java-file-backed-merge.

## non-goals

- No protocol version, public error-code, payload parser or size-limit changes.

## slices

- global_gate: none

### S1 — Enforce one explicit status property
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`
- **Gate**: e2e
- **Decisions**: Track status presence separately from its boolean value and reject a second ok property before diagnostic/payload handling. Reuse the current Java source smoke and leave all other header fields unchanged.
- acceptance:
  - "Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` and verify missing-status and duplicate-status synthetic frames fail as transport errors while valid diagnostics, merge, inspect, limits and timeout/reap checks pass."
  - "Run `bun run validate`."
- ledger: {"activeMs":193372,"agent":"gpt-6.2-sol","at":"2026-12-20T04:54:49.372Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-560feee2-S1/reject-absent-or-duplicate-java-frame-status","wallMs":193372}
- shipped-in: `e6cf48432d2b`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` and verify missing-status and duplicate-status synthetic frames fail as transport errors while valid diagnostics, merge, inspect, limits and timeout/reap checks pass.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T04:49:11.120Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-560feee2-all/work"}
