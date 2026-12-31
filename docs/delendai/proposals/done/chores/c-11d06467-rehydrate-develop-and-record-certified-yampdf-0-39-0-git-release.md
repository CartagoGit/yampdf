---
id: c-11d06467
title: "Rehydrate develop and record certified YamPdf 0.39.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:15:58.375Z
shipped-in:
  - "da3a9a7221bd"
---

# c-11d06467 — Rehydrate develop and record certified YamPdf 0.39.0 Git release

## goal

Reconcile the validated main merge and record exact released Git identities with the Release Engine while preserving independent publication evidence.

## why

PR77 promoted exact certified eab6ffef to main 75a28ef216dfe14af221ae86ee2b6b30ecda2943. The guarded release finish published v0.39.0 pre-alpha and exact component tags, and dispatched npm run50680590308. Packagist exposes PHP0.14.0 with PHP>=7.4 at the exact main commit. Develop must include main ancestry and mechanically recorded Git release before registry receipts are updated.

## non-goals

- No manual version edits, tag rewrites, stage change, new registry write, or production deployment.
- Preserve prior npm and Composer public receipts, qualification records and historical publication evidence. Public registry observations and ordinary consumer proofs are recorded separately.

## slices

- global_gate: none

### S1 — Reconcile exact certified main and record tagged release
- **Status**: done
- **DependsOn**: [c-ddfebfde, c-7093dda8]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Fetch exact annotated tags and origin/main. Merge the certified main release into this isolated official work unit only, then use record.script.ts --revision=75a28ef216dfe14af221ae86ee2b6b30ecda2943 --tag=v0.39.0. Preserve publication receipts/history and qualifications byte-for-byte, require exact project/component version identities, repeat record idempotently and validate before certified delivery.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=75a28ef216dfe14af221ae86ee2b6b30ecda2943 --tag=v0.39.0` and verify main ancestry and exact Git tags/recorded component identity; rerun record and verify no diff."
  - "Run `git diff -- releases/state.json` and assert prior registry receipt/history and qualification objects remain byte-equivalent, then `bun run validate` and relevant release engine tests."
- shipped-in: `da3a9a7221bd`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at da3a9a7221bd, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Replayed exact v0.39.0 recorder twice from historical d8ff8209c; both ledger SHA-256 values 5a8eddf9 equal shipped da3a9a7221bd bytes; annotated tag peels to 7… (2) Canonical JSON hashes for publicationReceipts, publicationHistory and alphaQualificationTarget match between parent and shipped commit; bun run validate and fu… — Exact historical tag, component ledger and preserved registry objects verified; no publication.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=75a28ef216dfe14af221ae86ee2b6b30ecda2943 --tag=v0.39.0` and verify main ancestry and exact Git tags/recorded component identity; rerun record and verify no diff.
- Run `git diff -- releases/state.json` and assert prior registry receipt/history and qualification objects remain byte-equivalent, then `bun run validate` and relevant release engine tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":451618,"agent":"gpt-6.2-sol","at":"2026-12-20T21:16:19.415Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-11d06467-all/record-v039-release","wallMs":1943618}
