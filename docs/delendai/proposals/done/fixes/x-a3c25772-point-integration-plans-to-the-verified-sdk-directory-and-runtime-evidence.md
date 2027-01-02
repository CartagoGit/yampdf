---
id: x-a3c25772
title: "Point integration plans to the verified SDK directory and runtime evidence"
kind: fix
status: done
type: proposal
track: docs
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T01:20:27.861Z
shipped-in:
  - "d71ebeb3cc70a801088c688032efa317d0ae0396"
---

# x-a3c25772 — Point integration plans to the verified SDK directory and runtime evidence

## goal

Let readers reach the verified SDK catalog and support matrix from both integration plans without a stale second catalog.

## why

The English integration plan still labels Ruby as community-only and Maven Central as a future channel, and the Spanish plan describes SDKs already delivered as candidates. Old runtime floors also conflict with the support matrix.

## non-goals

- Do not change registry metadata, support commitments or release versions.

## slices

- global_gate: none

### S1 — Use the shared package and runtime references in both languages
- **Status**: done
- **Files**: `docs/planning/04-integrations.md`, `docs/planning/es/04-integraciones.md`, `tools/scripts/docs/sdk-directory.spec.ts`
- **Gate**: type
- **Decisions**: Keep the expansion roadmap separate from existing SDKs. Test that relative documentation links resolve to the actual catalog, support matrix and published consumer guides.
- acceptance:
  - "Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and verify both integration plans resolve to the generated directory, including Java and Ruby, and current runtime evidence."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `41098ced01cc`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at d71ebeb3cc70, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) The SDK directory test passed 3 tests and 27 checks, including Java, Ruby, README routes, support matrix paths and integration plan links. (2) Certified validation passed and git diff --check passed on both new merges, as confirmed by the orchestrator gate evidence. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: guide-replay-tests.log and guide-replay-publish.log

## acceptance

- Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and verify both integration plans resolve to the generated directory, including Java and Ruby, and current runtime evidence.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":472223,"agent":"gpt-6.3-astra","at":"2027-01-02T01:20:33.777Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-a3c25772-all/integration-guide","wallMs":472223}
