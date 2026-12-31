---
id: c-2db4aea4
title: "Rehydrate develop and record certified YamPdf 0.43.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T16:50:11.417Z
shipped-in:
  - "8e1708a18fd7"
---

# c-2db4aea4 — Rehydrate develop and record certified YamPdf 0.43.0 Git release

## goal

Record the exact certified v0.43.0 pre-alpha Git release and carry its main ancestry in develop while preserving independent publication receipts.

## why

Promotion #86 merged certified d5cbab0d into main at 7249c22bc. The Git release and npm OIDC run have independent evidence and must be recorded separately.

## non-goals

- No version edits, tag rewrites, stage changes, registry writes or production deploys.
- Keep all prior registry receipts and qualifications intact.

## slices

- global_gate: none

### S1 — Reconcile exact certified main and record tagged release
- **Status**: done
- **DependsOn**: [c-ddfebfde, c-826ce8cd, c-11d06467, c-33eecd05, c-ecf14563]
- **Files**: `releases/state.json`, `docs/distribution.md`, `tools/scripts/release/engine/publish.script.ts`, `tools/scripts/release/engine/reconcile-packagist.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/release-publication.service.ts`, `new:tools/scripts/release/engine/release-registry-scope.service.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/tests/reconcile-packagist.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release-publication.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/release.script.ts`
- **Gate**: type
- **Decisions**: Include only the reviewed npm-only release engine changes from the distribution unit, preserve the origin tag object's publication scope and require matching existing registry aliases. Reuse the normal Release Engine recorder to record exact main; retain all registry history and confirm idempotence. Leave the distribution unit and registry-facing aliases pending.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=7249c22bc038ce36944724402e58e4f895307068 --tag=v0.43.0` twice. Verify exact main ancestry, component versions, preserved registry evidence, and byte idempotence."
  - "Run `bun test tools/scripts/release/engine/tests` for exact origin tag authentication, missing deferred aliases, normal release publication, and receipt preservation."
  - "Run `bun run validate` and `bun run typecheck`."
- shipped-in: `8e1708a18fd7`
- ledger: {"activeMs":679948,"agent":"gpt-6.2-sol","at":"2026-12-27T16:57:56.948Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-2db4aea4-S1/record-0-43-0","wallMs":679948}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 8e1708a18fd7, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 3/3: (1) Exact v0.43.0 recorder replayed twice from historical f3e87a138 checkout; both SHA-256 values aab19a05 equal shipped 8e1708a18fd7 ledger bytes, preserving prio… (2) Full release engine suite passed 418/418 across 33 files in review unit, covering tag authentication, aliases, publication and receipt preservation. (3) bun run validate and bun run typecheck both passed in complete review unit. — Independent exact historical replay; no release or registry write.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=7249c22bc038ce36944724402e58e4f895307068 --tag=v0.43.0` twice. Verify exact main ancestry, component versions, preserved registry evidence, and byte idempotence.
- Run `bun test tools/scripts/release/engine/tests` for exact origin tag authentication, missing deferred aliases, normal release publication, and receipt preservation.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T16:50:17.066Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2db4aea4-all/work"}
