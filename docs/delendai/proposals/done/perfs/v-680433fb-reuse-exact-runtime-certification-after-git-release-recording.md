---
id: v-680433fb
title: "Reuse exact runtime certification after Git release recording"
kind: perf
status: done
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:10:21.123Z
shipped-in:
  - "e328bfd9420ad4a4a18165772d1cdcb7eb3e948d"
---

# v-680433fb — Reuse exact runtime certification after Git release recording

## goal

Avoid rebuilding and rerendering unchanged runtime code after recording a Git release already tested at the same carried versions; continue checking the release-aware Docs and the exact candidate aggregate.

## why

After v0.55.1 passed certification, record-only merge b17e51e38 changed three metadata files and restarted Core, bindings and Preview in run 52393352724. It left carried SDK versions, worker adoption and all public registry receipts unchanged. The retained per-surface certification already has an exact-parent metadata proof for a related independent app version case.

## non-goals

- Skipping runtime tests on changes to SDK versions, registry evidence, worker bindings, code or test inputs; changing publication timing or authority; removing the retained ancestry check or weakening Docs.

## slices

- global_gate: none

### S1 — Prove the narrow Git recording change across exact ancestry
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: For Core, bindings and Preview only, allow the existing retained proof to cover a changed release ledger when each touching edge changes exclusively validated Git release recording metadata and the carried versions, publication fields, worker adoption and other state are completely equal. Require the exact annotated Git release and its ancestral source. Keep malformed, non-forward, mixed or incomplete metadata on the normal gate and retain Docs coverage.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with an annotated release-record fixture, missing tag, version or worker changes, and unchanged recorded registry receipts."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate` and `git diff --check`. Replay the proof against the exact v0.55.1 release-record range."
- shipped-in: `e328bfd9420a`
- ledger: {"activeMs":1045000,"agent":"gpt-6.2-sol","at":"2026-12-28T22:33:19.256Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-680433fb-S1/reuse-exact-runtime-certification-after-git","wallMs":1045000}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @3b45a3a
- review-log: approved by gpt-6.3-astra — verified at e328bfd9420a, validate exit 0 and tests 122/122 claimed, no recorded run cited; acceptance 2/2: (1) 122/122 certification tests passed including annotated vs absent and lightweight tags and changes to worker adoption, version and publication receipts. (2) Workflow audit, typecheck, validate and git diff --check passed. Replayed all six commits 2e1bbf70d6..b17e51e386 with proveReleaseMetadataPaths. The sole exemp… — Reviewed the shipped change and current CI workflow. Ran bun test tools/scripts/ci/certification.spec.ts, workflows.script.ts, typecheck and validate on c79065de5.

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with an annotated release-record fixture, missing tag, version or worker changes, and unchanged recorded registry receipts.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate` and `git diff --check`. Replay the proof against the exact v0.55.1 release-record range.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:10:29.882Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-680433fb-all-G3/reuse-certified-runtime-after-release-recording"}
