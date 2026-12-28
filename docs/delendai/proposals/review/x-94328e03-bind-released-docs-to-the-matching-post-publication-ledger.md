---
id: x-94328e03
title: "Bind released Docs to the matching post-publication ledger"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T10:00:11.060Z
---

# x-94328e03 — Bind released Docs to the matching post-publication ledger

## goal

Serve release-pinned documentation that projects the exact public package receipts for that release from the certified integration ledger.

## why

The v0.50.0 tag still carries a v0.49.0 ledger and older Rust, Python and Java publication receipts. Building Pages from the certified main tag alone therefore omits the verified public installation evidence recorded on develop after tagging.

## non-goals

- Changing package versions, publishing packages or deploying Pages as part of verification.

## slices

- global_gate: none

### S1 — Resolve one exact publication view for Docs surfaces
- **Status**: pending
- **Files**: `new:apps/docs/src/data/distribution-ledger.service.ts`, `new:apps/docs/tests/distribution-ledger.spec.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/data/distribution.service.ts`, `apps/docs/src/data/app-versions.service.ts`, `libs/package-downloads/downloads.registry.ts`
- **Gate**: type
- **Decisions**: Keep source and app versions pinned to the annotated project release. Read the released versions and manifest from that source. Admit only committed post-publication ledger evidence with the same project release identity and carried component versions; share the resulting distribution projection across the Docs routes.
- acceptance:
  - "Run `bun test apps/docs/tests/` to prove that a reconciled ledger exposes exact public receipts across Installation, Playground and Downloads, and that mismatched release identities or carried component versions fail closed."
- shipped-in: `fee57d789e58`
- ledger: {"activeMs":120646,"agent":"gpt-6-luna","at":"2026-12-28T10:23:22.646Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-94328e03-S1-G2/bind-released-docs-to-the-matching-post","wallMs":120646}

### S2 — Bind the hosted Docs artifact and Pages gate to both revisions
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `.github/workflows/docs.yml`, `.github/actions/build-docs/action.yml`, `.github/workflows/pages.yml`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Require the selected ledger commit to be reachable from origin/develop and contain the annotated release in its ancestry. Record the ledger SHA in the hosted artifact and validate it before deployment. Preserve source-only snapshot behavior for ordinary non-release Docs builds.
- acceptance:
  - "Run `bun run validate` and verify a read-only Docs build on an exact promoted main commit with its paired reconciled ledger. Confirm the deployment gate rejects a missing, mismatched or untrusted ledger identity."
- shipped-in: `828251dfc5df`
- ledger: {"activeMs":35069,"agent":"gpt-6.2-sol","at":"2026-12-28T10:26:17.069Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-94328e03-S2/bind-released-docs-to-the-matching-post","wallMs":35069}

## acceptance

- Run `bun test apps/docs/tests/` to prove that a reconciled ledger exposes exact public receipts across Installation, Playground and Downloads, and that mismatched release identities or carried component versions fail closed.
- Run `bun run validate` and verify a read-only Docs build on an exact promoted main commit with its paired reconciled ledger. Confirm the deployment gate rejects a missing, mismatched or untrusted ledger identity.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T10:00:17.335Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-94328e03-all/work"}
