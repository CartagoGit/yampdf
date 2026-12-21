---
id: f-2925a1b9
title: "Distribute the managed Go SDK through its ordinary public module identity and verify independent consumers"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:17:37.351Z
---

# f-2925a1b9 — Distribute the managed Go SDK through its ordinary public module identity and verify independent consumers

## goal

Enable independently versioned Go modules using the existing canonical and nested release tags, with exact public proxy and checksum database verification and a clean consumer rendering real PDFs without manual native dependencies.

## why

The published v0.2.8 module is the older explicit-worker SDK. The managed SDK source now provisions verified native dependencies on demand, but ordinary public consumers have not yet installed that implementation. The release catalog must express the established Go module channel, while published status must remain evidence-based.

## non-goals

- No external registry credential or write, direct VCS fallback, manual tag mutation, local replace directive in public proof, or claim that the unreleased Go version is already public. No change to other SDK registry flags.

## slices

- global_gate: none

### S1 — Enable Go registry identity and prepare exact public consumer proof
- **Status**: review
- **Files**: `releases/components.json`, `releases/compatibility.json`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `product/yampdf/bindings/go/README.md`, `new:tools/scripts/package/go-public-consumer-proof.script.ts`, `new:tools/scripts/package/go-public-consumer-proof.spec.ts`, `tools/scripts/package/release-download-plan.spec.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`
- **Gate**: type
- **Decisions**: Use ledger and exact nested module tag with existing staged worker pin admission. Go public access needs no registry write authorization. Reuse shared owned fixture, bounded toolbox, pinned manifest and PDF oracle, and derive module identity from catalog. Require canonical annotated component and nested tags at one promoted commit, ordinary public proxy plus checksum database, no fallback/direct credentials, exact source and module sums, no replace. Independently installed external Go consumer activates worker for PDF-only first operation without browser, then HTML render A5, save/inspect/merge, real text and page oracle, warm disconnected process with verified cached worker/browser, scratch cleanup. Public execution is explicit and requires a certified published tag already on main; default invocation inert.
- acceptance:
  - "Run `bun run release:plan --json` and `bun run validate`; registry flags only enable Go and exact staged ledger release plan leaves unrelated core version unchanged."
  - "Run `bun test tools/scripts/package/go-public-consumer-proof.spec.ts` to reject wrong/missing tags, incorrect source pin or module identity, missing checksum evidence, cold/browser oracle and disconnected warm failures."
- shipped-in: `a0af73086272`
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Verify released ordinary Go module in isolated public consumer and record exact distribution evidence
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `releases/state.json`, `new:tools/scripts/release/engine/record-go.script.ts`, `new:tools/scripts/release/engine/tests/record-go.spec.ts`, `tools/scripts/package/go-public-consumer-proof.script.ts`, `tools/scripts/package/go-public-consumer-proof.spec.ts`
- **Gate**: type
- **Decisions**: Run S1 public proof against actual certified tagged semver using the existing toolbox, one bounded compilation at a time; only an exact successful receipt can feed canonical public distribution evidence. Verify proxy module checksums and pinned exact commit independently, no local substitute. Amend files to actual canonical publication schema before implementation.
- acceptance:
  - "Run `bun tools/scripts/package/go-public-consumer-proof.script.ts VERSION COMMIT --promotion=PR --output=ABSOLUTE_CHECKPOINT --live` to verify ordinary public go get/real PDF oracles and network-none warmed run; record exact evidence and remove scratch."
  - "Run `bun test tools/scripts/release/engine/tests/record-go.spec.ts` to ensure failure leaves publication status unverified."
- ledger: {"activeMs":865290,"agent":"gpt-6.2-sol","at":"2026-12-21T00:26:21.290Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-2925a1b9-S2/go-public-receipt","wallMs":3359290}
- shipped-in: `a9d01ee23c24`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-go.spec.ts @a9d01ee

## acceptance

- Run `bun run release:plan --json` and `bun run validate`; registry flags only enable Go and exact staged ledger release plan leaves unrelated core version unchanged.
- Run `bun test tools/scripts/package/go-public-consumer-proof.spec.ts` to reject wrong/missing tags, incorrect source pin or module identity, missing checksum evidence, cold/browser oracle and disconnected warm failures.
- Run `bun tools/scripts/package/go-public-consumer-proof.script.ts VERSION COMMIT --promotion=PR --output=ABSOLUTE_CHECKPOINT --live` to verify ordinary public go get/real PDF oracles and network-none warmed run; record exact evidence and remove scratch.
- Run `bun test tools/scripts/release/engine/tests/record-go.spec.ts` to ensure failure leaves publication status unverified.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T23:17:44.082Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-2925a1b9-all-G2/go-public-distribution"}
