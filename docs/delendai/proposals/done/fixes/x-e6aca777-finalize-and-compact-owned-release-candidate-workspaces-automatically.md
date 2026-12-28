---
id: x-e6aca777
title: "Finalize and compact owned release candidate workspaces automatically"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:33:32.674Z
shipped-in:
  - "e0c3a65b85f6ccbce698104cc73566842a8cb852"
---

# x-e6aca777 — Finalize and compact owned release candidate workspaces automatically

## goal

Make the normal candidate preparation, Git release recording and verified registry receipt workflow automatically retain only current or active candidate data and compact ended historical generated files into auditable receipts, using the existing ownership and locking contract.

## why

User explicitly requested automatic cleanup as a normal project mechanism. Actual .cache/yampdf reached 136 GiB, old .cache/yampdf/release-candidates held 17 obsolete versions and root dist had v0.6.0/v0.6.1/v0.23.0. Manual cleanup restored approximately 5.9 GiB before owned rebuild and preserved exact hashes/receipts and compact source bundles. Existing registry-candidate.script.ts stores component outputs under .cache/yampdf/registry-candidates/<commit>/<component>; current release finish tags and dispatches npm before the Git and public receipt ledger is reconciled, so deletion merely on new version or tag would lose pending candidate inputs. x-f5d1eadf provides canonical owner/lock/inventory lifecycle for local Cargo checks; extend it, without parallel cleanup mechanism.

## non-goals

- No deletion of arbitrary checkpoints, user input, source files, external cache roots, or old unmarked candidate data without verified ownership; existing historical remediation already handled separately.
- No registry writes, deployment, new repository, or deletion of public GitHub releases/tags. Do not remove pending npm or other component artifacts before their exact receipt/publication state is final.

## slices

- global_gate: none

### S1 — Mark and finalize owned registry-candidate workspaces from exact source identity
- **Status**: done
- **Files**: `tools/scripts/cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `tools/scripts/cache/repository-cache.script.ts`, `new:tools/scripts/cache/release-candidate-cache.service.ts`, `new:tools/scripts/cache/release-candidate-cache.spec.ts`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/record-npm.script.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: e2e
- **Decisions**: Use exact component/commit/version receipt and current release/distribution ledger semantics to classify active, pending, finalized and expired owned candidates. Add candidate kind to canonical ownership/lock API or reuse its stable lock and marker primitives with release-specific finalization predicate. Mark before preparation, hold stable lock across prepare/rehearse/verify and compact candidate only after normal successful recording confirms its historical lifecycle is final; no archive-only guess or age-only eviction. Current candidate, previous repository state necessary for pending publication, and active locks remain protected. Preserve compact atomic receipt manifest of exact version/source/path/digests, certification run/attempt, and any required reports before deleting reproducible generated package files; fail closed on missing/malformed receipt or ownership. Normal preparation/startup and successful record commands invoke cleanup automatically; not a separate user timer. Failed attempts retain bounded diagnostic receipts, inactive owned transient stages are cleaned after proven inactivity. Do not leak credentials or inspect arbitrary external directories; Linux lock implementation and conservative cross-platform equivalent/fallback align with existing cache service. Rejoin x-f5d1eadf and coordinate Preview/native lifecycle followups to avoid concurrent editing shared service.
- acceptance:
  - "Run `bun test tools/scripts/cache/release-candidate-cache.spec.ts tools/scripts/cache/repository-cache.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail`; fixture models two successive exact release versions, current/pending/active candidates preserved, old finalized owned candidates are compacted by normal prepare/record entrypoint without manual cache prune, malformed/unknown/foreign/symlink/failed receipt remains protected, interrupted cleanup resumes safely."
  - "Run `bun run typecheck`, `bun run validate` and the existing release recording tests; demonstrate normal exact candidate preparation and Git/npm receipt recording fixture exercises automatic cleanup without registry writes or production deployment, with retained manifest digests and bounded bytes."
- ledger: {"activeMs":728709,"agent":"gpt-6.2-sol","at":"2026-12-20T19:41:35.709Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e6aca777-S1/finalize-and-compact-owned-release-candidate","wallMs":728709}
- shipped-in: `a2b3882fea4e`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at e0c3a65b85f6, validate exit 0 and tests 77/79 claimed, no recorded run cited; acceptance 2/2: (1) On the current develop tip, 43 pass, 2 skipped Maven cases, 0 fail (175 assertions). Fixtures cover retained compact receipt digest, idempotent retry, current/… (2) bun run typecheck and bun run validate passed. The prepare/Git entrypoint plus record-npm suites passed 35/35 (230 assertions); normal npm recording compacts o… — Independent review: the candidate cache compacts only owned, inactive, non-current candidates after exact public ledger receipt and archive-digest checks. It serializes a compact receipt before unlinking, validates all artifacts before removal, uses the stable external lock, and preserves pending, active, unknown, malformed, symlink, foreign, or altered data. No registry writes or deployments occurred; two Maven fixture cases were skipped.

## acceptance

- Run `bun test tools/scripts/cache/release-candidate-cache.spec.ts tools/scripts/cache/repository-cache.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail`; fixture models two successive exact release versions, current/pending/active candidates preserved, old finalized owned candidates are compacted by normal prepare/record entrypoint without manual cache prune, malformed/unknown/foreign/symlink/failed receipt remains protected, interrupted cleanup resumes safely.
- Run `bun run typecheck`, `bun run validate` and the existing release recording tests; demonstrate normal exact candidate preparation and Git/npm receipt recording fixture exercises automatic cleanup without registry writes or production deployment, with retained manifest digests and bounded bytes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T13:33:44.104Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e6aca777-all/work"}
