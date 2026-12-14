---
id: c-3128a463
title: "Prepare the YamPdf 0.21.1 pre-alpha release candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.23
createdAt: 2026-12-14T00:50:36.360Z
---

# c-3128a463 — Prepare the YamPdf 0.21.1 pre-alpha release candidate

## goal

Mechanically prepare the project patch and its TypeScript SDK and runner component versions for the guarded release promotion.

## why

The release engine classifies the bounded npm worker cache implementation as a patch and carries the SDK version into the runner. This checkpoint also brings the reviewed operator and npm default channel policy to main through the existing promotion gate.

## non-goals

- Changing the lifecycle from pre-alpha or invoking a registry outside the authorized GitHub Actions npm workflow.

## slices

- global_gate: none

### S1 — Generate and validate the release candidate metadata
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `apps/yampdf/CHANGELOG.md`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Run the existing release engine against origin/main, retain its mechanical version and changelog output, and require the protected Git release process before tags or npm are changed.
- acceptance:
  - "`bun run validate` confirms version ledger and compatibility alignment after preparation."
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` proves that protected promotion and publication still require the exact candidate."
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release_gates.spec.ts @b4f819a
- ledger: {"activeMs":84251,"agent":"gpt-6-luna","at":"2026-12-14T00:55:54.251Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-3128a463-S1/prepare-0-21-1","wallMs":84251}
- shipped-in: `7f8fc0d5e268`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release_gates.spec.ts @b4f819a

## acceptance

- `bun run validate` confirms version ledger and compatibility alignment after preparation.
- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` proves that protected promotion and publication still require the exact candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T00:51:09.602Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-3128a463-all-G2/work"}
