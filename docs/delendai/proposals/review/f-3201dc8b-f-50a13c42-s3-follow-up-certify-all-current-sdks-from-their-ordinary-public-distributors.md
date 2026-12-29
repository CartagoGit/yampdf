---
id: f-3201dc8b
title: "f-50a13c42 S3 follow-up: Certify all current SDKs from their ordinary public distributors"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-27
follows: f-50a13c42 S3
---

# f-3201dc8b — f-50a13c42 S3 follow-up: Certify all current SDKs from their ordinary public distributors

## goal

Deliver f-50a13c42 S3, which was reopened while f-50a13c42 was in review:

- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle. Record reproducible receipts, and require complete true with no unavailable or failed lanes.: S3 was reopened while f-50a13c42 was in review
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and validate the Downloads links and receipts from the same complete matrix.: S3 was reopened while f-50a13c42 was in review
- Run `bun run typecheck` and `bun run validate`.: S3 was reopened while f-50a13c42 was in review

## why

A proposal in review never returns to work: f-50a13c42 S3 is delegated here (follow-up), so the rest of f-50a13c42 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-50a13c42: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify all current SDKs from their ordinary public distributors
- **Status**: review
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `libs/package-downloads/native-distribution.service.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/docs/tests/downloads.spec.ts`, `docs/delendai/evidence/public-distribution-matrix.md`
- **Gate**: type
- **Decisions**: Reuse the shared live matrix, release receipts and public consumer isolation. Absent Java and native channels remain pending. A private archive cannot substitute for an ordinary public install. Public registry permissions follow project policy.
- acceptance:
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle. Record reproducible receipts, and require complete true with no unavailable or failed lanes. — proven by tools/scripts/package/public-distribution-matrix.spec.ts, libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts"
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and validate the Downloads links and receipts from the same complete matrix. — proven by tools/scripts/package/public-distribution-matrix.spec.ts, libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts"
  - "Run `bun run typecheck` and `bun run validate`. — proven by tools/scripts/package/public-distribution-matrix.spec.ts, libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts"
- shipped-in: `6107b3047f29`
- ledger: {"activeMs":2025399,"agent":"gpt-6.3-astra","at":"2026-12-29T16:29:13.399Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.3-astra/f-3201dc8b-S1/f-50a13c42-s3-follow-up-certify-all-current-sdks","wallMs":805667399}
- review-state: in_review
- review-implementer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/package/public-distribution-matrix.spec.ts,libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @7199693
- criterion-evidence: 3 pass tools/scripts/package/public-distribution-matrix.spec.ts,libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @7199693
- criterion-evidence: 2 pass tools/scripts/package/public-distribution-matrix.spec.ts,libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @7199693

## acceptance

- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle. Record reproducible receipts, and require complete true with no unavailable or failed lanes. — proven by tools/scripts/package/public-distribution-matrix.spec.ts, libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and validate the Downloads links and receipts from the same complete matrix. — proven by tools/scripts/package/public-distribution-matrix.spec.ts, libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts
- Run `bun run typecheck` and `bun run validate`. — proven by tools/scripts/package/public-distribution-matrix.spec.ts, libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T18:11:06.900Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3201dc8b-all/work"}
