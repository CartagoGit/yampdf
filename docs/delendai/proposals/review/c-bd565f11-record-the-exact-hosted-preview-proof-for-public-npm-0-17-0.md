---
id: c-bd565f11
title: "Record the exact hosted Preview proof for public npm 0.17.0"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T18:14:07.327Z
---

# c-bd565f11 — Record the exact hosted Preview proof for public npm 0.17.0

## goal

Make the published npm archive, isolated public install and hosted Preview proof independently traceable from the release evidence.

## why

The verified npm evidence links the package and provenance but omits the same-run packaged Preview job and its archive and worker digests.

## non-goals

- No public registry writes or production deployment.
- No public claim for separately staged SDK artifacts.

## slices

- global_gate: none

### S1 — Bind the hosted Preview report to the public npm archive
- **Status**: review
- **Files**: `docs/delendai/evidence/npm-0.17.0-publication.md`
- **Gate**: type
- **Decisions**: Verify the immutable Actions artifact digest and the archive SHA-256 across the Preview job, npm publication ledger and public registry bytes. State the tested scope as the packaged Preview lane and keep the ordinary public install evidence separate.
- acceptance:
  - "Use `gh api repos/CartagoGit/yampdf/actions/runs/52140191023/artifacts` and `sha256sum` to verify the hosted proof artifact; compare its exact TypeScript archive digest, certified source and worker with the npm publication."
  - "Use `unzip -p` to verify the JUnit and archive receipt inside the verified artifact. Record run links and observed test counts and identify which other SDK archives were staged."
  - "Run `bun run validate`."
- shipped-in: `370818b93d32`
- ledger: {"activeMs":44564,"agent":"gpt-6.2-sol","at":"2026-12-27T18:16:13.564Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-bd565f11-S1/link-hosted-preview-evidence","wallMs":44564}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Use `gh api repos/CartagoGit/yampdf/actions/runs/52140191023/artifacts` and `sha256sum` to verify the hosted proof artifact; compare its exact TypeScript archive digest, certified source and worker with the npm publication.
- Use `unzip -p` to verify the JUnit and archive receipt inside the verified artifact. Record run links and observed test counts and identify which other SDK archives were staged.
- Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T18:14:12.273Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-bd565f11-all/work"}
