---
id: c-243f0bfb
title: "Record verified crates.io YamPdf 0.15.0 publication and actual public Rust consumer proof"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:53:12.470Z
---

# c-243f0bfb — Record verified crates.io YamPdf 0.15.0 publication and actual public Rust consumer proof

## goal

Record the real independently versioned crates.io publication for core/v0.15.0 in the canonical registry ledger only after exact hosted certification and ordinary public install/cold and disconnected warm PDF proof.

## why

Owner-authorized bootstrap workflow 50689327172 attempt 2 on certified project main v0.40.0 (promotion 78, merge 11ef774806aeb8d6237411a28cd6af9ef5404c22) passed candidate, publish and public-consumer jobs. Core component core/v0.15.0 is historical promotion 75, commit b72554881b4195fcd31a447a7d772cb56bccf6d9. Public crates.io sparse index and downloaded archive match exact certified SHA256 8d111741ef7a91da00c4b3e926d4dfbe52a4e75f17426ab8cf5fe61bcbc8f457. Public consumer resolved ordinary registry package, verified Cargo.lock checksum, rendered actual A5 PDF cold, inspected 1 page, merged 2 pages and saved, and repeated rendering with network physically disconnected. Browser activation hash and cleanup verified. The exact official read-only recorder admitted this evidence after x-8649fb19 corrected Git command framing, without changing ledger. The owner confirmed future trusted publishing setup. Source artifacts are retained in .cache/yampdf/checkpoints/release-0.40.0/crates-bootstrap-50689327172.

## non-goals

- No new registry upload, tag or component version, token inspection/revocation, other registry receipt changes, or production deployment.

## slices

- global_gate: none

### S1 — Persist official actual public crate receipt without changing historical evidence
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/crates-0.15.0-publication.md`
- **Gate**: type
- **Decisions**: Run the existing record-crates.script.ts against the exact completed attempt 2, candidate directory and historical component promotion 75 plus workflow authority promotion 78. Downloaded evidence is read-only, strict SHA256 checked; the recorder re-reads the exact hosted artifact digests and anonymous registry archive. Use --record only in this isolated unit, then confirm only core publishedVersion, published.core, publicationReceipts.core and publicationHistory.core[0.15.0] changed. Preserve all prior npm/PHP receipts, component releases, version and historical qualifications. Add concise human evidence linked to official crate and run, including observed cold/warm proof and user-confirmed OIDC configuration state separately from first publication.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-crates.script.ts` with exact candidate/tag/promotion/workflow-promotion/run/attempt and --record in isolated unit; require recorded=true and exact public digest, source, proof and cleanup fields."
  - "Run `bun test tools/scripts/release/engine/tests/record-crates.spec.ts` and `bun run validate`; compare previous ledger except four core receipt fields byte-equivalent, `git diff --check` passes, and source contains no credentials."
- shipped-in: `66521f1c6998`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record-crates.script.ts` with exact candidate/tag/promotion/workflow-promotion/run/attempt and --record in isolated unit; require recorded=true and exact public digest, source, proof and cleanup fields.
- Run `bun test tools/scripts/release/engine/tests/record-crates.spec.ts` and `bun run validate`; compare previous ledger except four core receipt fields byte-equivalent, `git diff --check` passes, and source contains no credentials.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":82330,"agent":"gpt-6.2-sol","at":"2026-12-20T22:53:20.227Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-243f0bfb-all/crates-bootstrap-public-receipt","wallMs":82330}
