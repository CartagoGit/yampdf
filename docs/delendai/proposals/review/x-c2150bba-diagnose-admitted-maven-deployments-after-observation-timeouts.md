---
id: x-c2150bba
title: "Diagnose admitted Maven deployments after observation timeouts"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T08:50:20.927Z
---

# x-c2150bba — Diagnose admitted Maven deployments after observation timeouts

## goal

Distinguish a submitted, still processing or published deployment from a failed validation without requesting an upload.

## why

The exact historical 0.3.6 attempt ended with a submitted journal and did not pass the read-only diagnostic, yet the immutable version later became public.

## non-goals

- Restoring removed workflow artifacts or changing publisher authority, uploads, polling budgets or release versions.

## slices

- global_gate: none

### S1 — Observe exact accepted deployment status
- **Status**: pending
- **Files**: `tools/scripts/package/maven-diagnostic.script.ts`, `tools/scripts/package/maven-diagnostic.spec.ts`, `tools/scripts/package/maven-publication.service.ts`, `docs/distribution.md`, `.github/workflows/publish-maven.yml`
- **Gate**: none
- **Decisions**: Retain attempt-bound GitHub evidence and the protected status-only endpoint. Parse the same provider states for polling and diagnosis.
- acceptance:
  - "Run `bun test tools/scripts/package/maven-diagnostic.spec.ts tools/scripts/package/maven-publication.spec.ts` to cover exact admitted submitted and failed journals, allowed provider states, matching coordinates, and status-only requests."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass tools/scripts/package/maven-diagnostic.spec.ts,tools/scripts/package/maven-publication.spec.ts @f01a721
- shipped-in: `db4036925470`
- ledger: {"activeMs":85469,"agent":"gpt-6.2-sol","at":"2026-12-28T08:54:33.469Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c2150bba-S1/diagnose-admitted-maven-deployments-after","wallMs":85469}

## acceptance

- Run `bun test tools/scripts/package/maven-diagnostic.spec.ts tools/scripts/package/maven-publication.spec.ts` to cover exact admitted submitted and failed journals, allowed provider states, matching coordinates, and status-only requests.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T08:50:28.073Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c2150bba-all/work"}
