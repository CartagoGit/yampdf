---
id: x-4aa93f92
title: "Remediate Astro security advisories in the documentation app"
kind: fix
status: review
type: proposal
track: docs
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T13:29:13.859Z
---

# x-4aa93f92 — Remediate Astro security advisories in the documentation app

## goal

Upgrade Astro and its lockfile to versions containing the authoritative GHSA fixes while preserving the static documentation build and supported Node workflows.

## why

Dependabot reports GHSA-26w7-cxv4-gfx2, GHSA-2pvr-wf23-7pc7 and GHSA-8hv8-536x-4wqp in the newly integrated Astro dependency. The current lock resolves Astro 5.18.2; the fixed versions supplied by the owner require a defensive dependency update and exact build evidence.

## non-goals

- Do not change documentation content, routing, deployment, or runtime behavior beyond dependency compatibility.
- Do not add a deployment workflow or publish packages.
- Do not broaden the remediation beyond the Astro dependency graph unless the lock resolver proves a required transitive update.

## slices

- global_gate: none

### S1 — Upgrade Astro to a fixed release and certify the static docs build
- **Status**: review
- **Files**: `apps/docs/package.json`, `bun.lock`
- **Gate**: type
- **Decisions**: Use the current official Astro release available from the lock resolver, provided it is compatible with the repository Node workflows. The advisory fixed floors are Astro 7.2.8, 6.4.6 and 6.3.3; record the resolved version in evidence rather than copying vulnerability metadata into application code.
- acceptance:
  - "`bun test apps/docs/tests/distribution.spec.ts --bail` passes."
  - "`DOCS_BASE=/yampdf bun run docs:build`, `bun run typecheck`, and `bun run validate` exit zero."
  - "`bun pm ls --all` shows the resolved Astro package at or above the applicable fixed version, and `.github/.node-lts-version` plus `docker/toolbox/Dockerfile` remain compatible with the official Node requirement."
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @67bd730
- ledger: {"activeMs":361819,"agent":"gpt-5.6-luna","at":"2026-12-12T13:39:22.819Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-4aa93f92-S1/remediate-astro-security-advisories-in-the","wallMs":361819}
- shipped-in: `50ee3961bcc6`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @67bd730

## acceptance

- `bun test apps/docs/tests/distribution.spec.ts --bail` passes.
- `DOCS_BASE=/yampdf bun run docs:build`, `bun run typecheck`, and `bun run validate` exit zero.
- `bun pm ls --all` shows the resolved Astro package at or above the applicable fixed version, and `.github/.node-lts-version` plus `docker/toolbox/Dockerfile` remain compatible with the official Node requirement.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-12T13:29:22.986Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-4aa93f92-all/work"}
