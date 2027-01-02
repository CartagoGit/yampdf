---
id: v-af31aa32
title: "Reuse certified npm worker artifacts for packaged Preview proof"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T01:01:34.211Z
shipped-in:
  - "9c1b2e3a408167f6b90ea5de0051a06645c398a9"
---

# v-af31aa32 — Reuse certified npm worker artifacts for packaged Preview proof

## goal

Reuse exact worker binaries from a completed and independently successful npm worker lane even when an unrelated downstream job makes that canonical workflow attempt fail.

## why

For published project v0.56.1, Preview run 52421001045 select-workers job 162156647302 rejected all eight historical standalone workflow candidates for different native build inputs. Its exact source (415e27343607bf58e6efa74acb9cde2f2e426c29, promotion 104) and v0.56.0 (df526d1c6727a533f7cf857d016b438c41f05f39, promotion 103) both produce worker fingerprint sha256:72c101c284e4d6074835fd794f662129cf6048af65933913f5479dbade61171a. However v0.56.0 built them in npm workflow 52410284635 attempt 1, whose source certification, eight platform jobs, assembly and upload all succeeded. Artifact 18098777911 (certified-workers-v0.56.0-52410284635-1) has authenticated API digest sha256:08798b0a4cba6c2ac4a09d2397e4d99183b832336cac022a1eca4f05d5037562 and an exact release SHA. The later packaged-preview-proof/package-execution job failed on unavailable TypeScript workspace tooling, making the run fail independently of the already assembled workers. Discovery and admission currently allow only successful standalone Preview attempts, so f-aafdc66a did not reuse these workers and the release started a new eight-platform matrix.

## non-goals

- Keep the original worker build receipts unchanged and run exact current release SDK and browser proof. No public attachment, package publication, replay of downstream job results, arbitrary workflow, or acceptance of unproven worker jobs.

## slices

- global_gate: none

### S1 — Discover and authenticate one earlier complete certified worker lane
- **Status**: done
- **Files**: `tools/scripts/package/preview-sdk-proof.service.ts`, `tools/scripts/package/preview-sdk-proof-receipt.spec.ts`
- **Gate**: type
- **Decisions**: Keep bounded discovery for the two exact canonical workflow paths, screening previous source fingerprint before fetching expensive promotion details where possible. Map each trusted path to its own unique source certification, eight supported target jobs, and assembly job namespace. Only consider completed workflow_dispatch attempts from canonical repository and head repository on main at an exact earlier ancestor release; canonical npm may have a failed aggregate only with complete successful worker evidence from that exact attempt and failure confined to downstream non-worker work. Require unique exact attempt-specific artifact name and authenticated artifact source/ZIP digest, unchanged project promotion, annotated tag, manifest, inventory, original build receipt/revision, per-file checksums and current fingerprint. Never adopt from an expired artifact, cancelled or incomplete workflow/lane, or failed/missing/duplicate worker or assembly/upload jobs. Preserve the normal fresh build when nothing passes.
- acceptance:
  - "Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts` with a canonical npm attempt whose downstream packaged Preview job failed after successful source certification, all eight worker builds and uploaded assembly. Admit only the exact old worker artifact while verifying the new release and preserving original receipts; keep the existing standalone success case."
  - "Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts` with missing, failed, duplicate and cancelled worker lane evidence, mismatched source/path/branch/repository/attempt, expired or tampered artifacts and changed fingerprints. Require rejection and fresh fallback. Run `bun run typecheck` and `bun run validate`."
- shipped-in: `9c1b2e3a4081`
- ledger: {"activeMs":296493,"agent":"gpt-6.2-sol","at":"2026-12-29T01:11:38.493Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-af31aa32-S1/reuse-certified-npm-worker-lane","wallMs":296493}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @c49fde2
- criterion-evidence: 2 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @c49fde2
- review-log: approved by gpt-6-luna — verified at 9c1b2e3a4081, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 2/2: (1) Exact acceptance suite passed in G106 at the delivered commit: bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts reported 15 pass, 0 fail, 125 e… (2) The same exact suite exercised missing, failed, duplicate, cancelled, mismatched and expired/tampered worker lane evidence, changed fingerprints, and fallback … — Independent G106 review. Delivered commit 9c1b2e3a408167f6b90ea5de0051a06645c398a9 is an ancestor of review HEAD. All acceptance evidence was executed in the owned review worktree; develop was not changed.

## acceptance

- Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts` with a canonical npm attempt whose downstream packaged Preview job failed after successful source certification, all eight worker builds and uploaded assembly. Admit only the exact old worker artifact while verifying the new release and preserving original receipts; keep the existing standalone success case.
- Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts` with missing, failed, duplicate and cancelled worker lane evidence, mismatched source/path/branch/repository/attempt, expired or tampered artifacts and changed fingerprints. Require rejection and fresh fallback. Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T01:01:40.190Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-af31aa32-all-G33/reuse-certified-npm-worker-lane"}
