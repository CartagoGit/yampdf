---
id: f-693db8e3
title: "Add Java destination-backed file merge with existing limits"
kind: feat
status: review
type: proposal
track: bindings
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:41:17.095Z
---

# f-693db8e3 — Add Java destination-backed file merge with existing limits

## goal

Add one Java API that merges ordered local PDFs directly to a destination under the existing neutral file-merge limits.

## why

YamPdfClient.merge(List<Path>) currently returns bytes and leaves destination handling to callers. Go and .NET already provide destination-backed merge patterns; Java has the shared InlinePdfLimitsConstant and source smoke needed to implement the same contract narrowly. Historical review and source provenance: {"proposalId": "f-50e4d244", "historicalProposalBlob": "6d0f4960c19109a7a3f96edeee73378c80f117c4", "derivedFrom": "f-50e4d244-proposal.json", "observedCurrentCommit": "82e5732f1"}. Retain archived evidence until resolved: refs/retired/fix/gpt-6.2-sol/f-e129f55e-all-G4/scope-java-file-backed-merge.

## non-goals

- Do not alter existing merge(List<Path>) or mergeBytes APIs, worker protocol, or unrelated Java operations.

## slices

- global_gate: none

### S1 — Publish Java mergeFiles destination contract
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/main/java/io/yampdf/InlinePdfLimitsConstant.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `tools/scripts/package/java-sdk-smoke.script.ts`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `product/yampdf/bindings/java/README.md`, `product/yampdf/bindings/java/api.snapshot.json`
- **Gate**: e2e
- **Decisions**: Mirror the established Go/.NET semantics: ordered local paths, destination return, refusal when destination exists unless overwrite is true, atomic publication, explicit positive deadline bounded by the neutral file-merge limits, and stable operation diagnostics. Generate Java limits from the same existing fileMergeSettings in the neutral schema, without editing generated output by hand.
- acceptance:
  - "Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` and verify ordered A5/A4 merge to a destination, default overwrite refusal, explicit overwrite replacement, invalid path handling, deadline/transport timeout and resulting geometry."
  - "Run `bun tools/scripts/bindings/inline-pdf-limits.script.ts --check`."
  - "Generate API snapshot with `bun run release:sdk-api-snapshot`, verify `bun run release:sdk-api-snapshot --check`, and document destination merge semantics in the Java README."
  - "Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":580337,"agent":"gpt-6.2-sol","at":"2026-12-20T06:53:39.337Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-693db8e3-S1/add-java-destination-backed-file-merge-with","wallMs":580337}
- shipped-in: `d764c610afa8`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` and verify ordered A5/A4 merge to a destination, default overwrite refusal, explicit overwrite replacement, invalid path handling, deadline/transport timeout and resulting geometry.
- Run `bun tools/scripts/bindings/inline-pdf-limits.script.ts --check`.
- Generate API snapshot with `bun run release:sdk-api-snapshot`, verify `bun run release:sdk-api-snapshot --check`, and document destination merge semantics in the Java README.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:41:27.462Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-693db8e3-all/work"}
