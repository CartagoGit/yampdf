---
id: x-2ef3a9b5
title: "Align quality and initial product scope with current release evidence"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T15:13:34.925Z
shipped-in:
  - "369bb7212c33"
---

# x-2ef3a9b5 — Align quality and initial product scope with current release evidence

## goal

Correct stale quality and initial product scope statements against the canonical publication and optional signing sources.

## why

docs/quality.md says no workflow publishes to a registry, but publish-npm.yml publicly published the protected v0.30.0 TypeScript artifact in run 49556284669. The exact receipt is recorded in releases/state.json. The Deferred honestly section groups npm with separately owner-authorized registry surfaces. docs/distribution.md already explains current authorization, packaging, OIDC and availability. docs/planning/01-product.md lists signatures in the historical exclusion list. The core now has an optional signing feature and empirical qualification in docs/quality.md. The initial scope and current capability need distinct dates and scope.

## non-goals

- Changes to registry authorization, GitHub deployment, product capability, or archived release receipts.
- Engine policy diagnostics, a separate runtime contract with its own acceptance evidence.

## slices

- global_gate: none

### S1 — Link publication and optional signing descriptions to their sources
- **Status**: done
- **Files**: `docs/quality.md`, `docs/planning/01-product.md`
- **Gate**: none
- **Decisions**: Reference existing workflow, distribution guidance and release ledger for live publication status, without duplicating package versions or operator policy. Keep the original phase scope intelligible while linking to the current optional certification evidence and support constraints.
- acceptance:
  - "Run `bun run validate` and verify the referenced distribution guide, release ledger, publication workflow, and optional signing evidence resolve."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and verify the description distinguishes candidate packaging from the guarded npm workflow."
- ledger: {"activeMs":157696,"agent":"gpt-6-luna","at":"2026-12-15T15:23:28.696Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-2ef3a9b5-S1/align-quality-docs-with-release-evidence","wallMs":157696}
- shipped-in: `369bb7212c33`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 369bb7212c33, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) bun run validate passed and apps/docs/tests/distribution.spec.ts passed 6/6 with 54 assertions; documented distribution guide, release ledger, publication work… (2) bun tools/scripts/ci/workflows.script.ts exited 0 with CI WORKFLOWS AUDIT PASS; docs distinguish candidate packaging from guarded npm publication — Independent gpt-5.6-luna review in G40. Exact source 369bb7212c33 reviewed; scope is docs/quality.md and docs/planning/01-product.md only. OIDC run 49556284669 and ledger evidence were treated as referenced evidence, not republished. Approval is scoped to this documentation slice.

## acceptance

- Run `bun run validate` and verify the referenced distribution guide, release ledger, publication workflow, and optional signing evidence resolve.
- Run `bun tools/scripts/ci/workflows.script.ts` and verify the description distinguishes candidate packaging from the guarded npm workflow.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T15:13:45.607Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-2ef3a9b5-all-G2/work"}
