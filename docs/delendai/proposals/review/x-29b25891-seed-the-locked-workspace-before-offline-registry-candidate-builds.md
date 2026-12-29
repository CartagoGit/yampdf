---
id: x-29b25891
title: "Seed the locked workspace before offline registry candidate builds"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:46:39.265Z
---

# x-29b25891 — Seed the locked workspace before offline registry candidate builds

## goal

Install the exact candidate's locked Bun workspace once before an offline registry build or receipt check imports the TypeScript release tooling.

## why

NuGet run 52410338436 and crates.io run 52410320468 stopped before OIDC because the certified /work clone mounted into the toolbox lacked TypeScript. Existing online seeding covers Cargo and Maven only; the worker-backed Python path also skips this seed.

## non-goals

- Changing registry credentials, public release permissions, candidate provenance, or enabling network access in candidate preparation and verification.

## slices

- global_gate: none

### S1 — Provision and verify the certified Bun workspace in the dependency seed phase
- **Status**: review
- **Files**: `.github/workflows/registry-candidate.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Require the certified bun.lock before provisioning. In the existing credential-free toolbox dependency seed, install non-TS workspaces with the frozen lockfile even when Cargo is skipped. Keep the existing host npm preparation as the only TS install. Preserve clean tracked source and offline preparation and receipt verification.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts` with a Bash fixture executing the exact dependency seed block for core, .NET, Python certified-worker, Java and TS."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run validate`, `bun run typecheck` and `git diff --check`. Validate with the existing toolbox that a seeded locked workspace resolves TypeScript without network access."
- shipped-in: `c97c06161fc0`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/registry-candidate.spec.ts @fe987f6
- ledger: {"activeMs":201000,"agent":"gpt-6.2-sol","at":"2026-12-28T23:51:35.292Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-29b25891-S1/locked-workspace-offline-registry-candidates","wallMs":201000}

## acceptance

- Run `bun test tools/scripts/package/registry-candidate.spec.ts` with a Bash fixture executing the exact dependency seed block for core, .NET, Python certified-worker, Java and TS.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run validate`, `bun run typecheck` and `git diff --check`. Validate with the existing toolbox that a seeded locked workspace resolves TypeScript without network access.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:46:48.250Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-29b25891-all-G9/locked-workspace-offline-registry-candidates"}
