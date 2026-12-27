---
id: c-2db4aea4
title: "Rehydrate develop and record certified YamPdf 0.43.0 Git release"
kind: chore
status: ready
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T16:50:11.417Z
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
- **Status**: pending
- **DependsOn**: [c-ddfebfde, c-826ce8cd, c-11d06467, c-33eecd05, c-ecf14563]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join the exact certified main in the isolated unit only. Use the existing Release Engine recorder and preserve registry evidence. Confirm idempotence before certified delivery.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=7249c22bc038ce36944724402e58e4f895307068 --tag=v0.43.0` twice. Verify the annotated tags, exact main ancestry, component versions and byte idempotence."
  - "Run `git diff -- releases/state.json` to verify preserved registry receipts and qualifications, then `bun run validate`."

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=7249c22bc038ce36944724402e58e4f895307068 --tag=v0.43.0` twice. Verify the annotated tags, exact main ancestry, component versions and byte idempotence.
- Run `git diff -- releases/state.json` to verify preserved registry receipts and qualifications, then `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T16:50:17.066Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2db4aea4-all/work"}
