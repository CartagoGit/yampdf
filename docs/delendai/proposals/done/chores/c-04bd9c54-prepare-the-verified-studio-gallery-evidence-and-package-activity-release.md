---
id: c-04bd9c54
title: "Prepare the verified studio gallery, evidence and package activity release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:30:59.617Z
shipped-in:
  - "ac50355e511034e5cf9e5aec50bee073e34fa110"
---

# c-04bd9c54 — Prepare the verified studio gallery, evidence and package activity release

## goal

Ship a numeric alpha minor for the native gallery, verified download providers, copyable SDK and evidence panels, language artwork and accessible charts.

## why

The previous release lacks native gallery PDFs on Pages and only plots npm daily activity. Shared application assets and the external MCP statistics dependency must ship with the versions computed by the Release Engine.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **DependsOn**: [c-4067d389, f-1e426a18, f-1ed9ad6f, f-1fa01d82, f-2de7d190, f-8068f2f0, f-eb65c9d8, f-f0fb66dd, v-1c711333, x-0c1a1034, x-1d61f39b, x-36465729, x-562b2594, x-5e154b8a, x-7ff8aeae, x-9f7bd61f, x-ca3c2ed0, x-dcc43a39]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `b2e34ff3955b`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ac50355e5110, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Second preparation for 0.69.0 produced identical SHA 26e5cae2ee34b and zero changes, with validate PASS and hosted gate success on 8a6c3b264827 — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer19-evidence-c-04bd9c54.json, matching preparation checksums and verified GitHub gate 52806644991

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":178000,"agent":"gpt-6.3-astra","at":"2026-12-30T17:31:06.371Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-04bd9c54-all/release-studio","wallMs":178000}
