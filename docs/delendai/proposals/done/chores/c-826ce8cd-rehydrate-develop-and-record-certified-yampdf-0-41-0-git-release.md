---
id: c-826ce8cd
title: "Rehydrate develop and record certified YamPdf 0.41.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:19:40.008Z
shipped-in:
  - "ed8324e62f02"
---

# c-826ce8cd — Rehydrate develop and record certified YamPdf 0.41.0 Git release

## goal

Reconcile the validated main merge and record exact released Git identities with the Release Engine while preserving independent publication evidence.

## why

PR79 promoted exact certified c50ea931 to main 78de381dea3b2e63a6fdb1d856fa842405945b69. The guarded release finish published v0.41.0 pre-alpha, Go0.2.9 nested/component tags, .NET0.2.9, Java0.3.2 and downloads0.1.10. NuGet run50699919096 and Maven run50699935163 dispatched; Go proxy already reports exact v0.2.9. Develop must include main ancestry and mechanically recorded Git release before registry receipts are updated.

## non-goals

- No manual version edits, tag rewrites, stage change, new registry write, or production deployment.
- Preserve prior npm, Composer, crates.io and Python public receipts, qualification records and historical publication evidence. Public registry observations and ordinary consumer proofs are recorded separately.

## slices

- global_gate: none

### S1 — Reconcile exact certified main and record tagged release
- **Status**: done
- **DependsOn**: [c-ed465c53, c-61d39924, x-df1e30ef, c-11d06467, c-ecf14563, c-ddfebfde]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Fetch exact annotated tags and origin/main. Merge the certified main release into this isolated official work unit only, then use record.script.ts --revision=78de381dea3b2e63a6fdb1d856fa842405945b69 --tag=v0.41.0. Preserve publication receipts/history and qualifications byte-for-byte, require exact project/component version identities, repeat record idempotently and validate before certified delivery.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=78de381dea3b2e63a6fdb1d856fa842405945b69 --tag=v0.41.0` and verify main ancestry and exact Git tags/recorded component identity; rerun record and verify no diff."
  - "Run `git diff -- releases/state.json` and assert prior registry receipt/history and qualification objects remain byte-equivalent, then `bun run validate` and relevant release engine tests."
- ledger: {"activeMs":440497,"agent":"gpt-6.2-sol","at":"2026-12-21T00:23:17.497Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-826ce8cd-S1/rehydrate-041-release","wallMs":440497}
- shipped-in: `ed8324e62f02`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at ed8324e62f02, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Replayed exact v0.41.0 recorder twice from historical 61b3e84ac; both ledger SHA-256 values 238a1c8a equal shipped ed8324e62f02 bytes; annotated tag peels to 7… (2) Canonical JSON hashes for publicationReceipts, publicationHistory and alphaQualificationTarget match between parent and shipped commit; bun run validate and fu… — Exact historical tag, component ledger and preserved registry objects verified; no publication.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=78de381dea3b2e63a6fdb1d856fa842405945b69 --tag=v0.41.0` and verify main ancestry and exact Git tags/recorded component identity; rerun record and verify no diff.
- Run `git diff -- releases/state.json` and assert prior registry receipt/history and qualification objects remain byte-equivalent, then `bun run validate` and relevant release engine tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-21T00:19:46.006Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-826ce8cd-all/work"}
