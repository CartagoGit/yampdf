---
id: x-ac0c4b70
title: "Bind npm benchmarks to the current public receipt across Git releases"
kind: fix
status: review
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T17:13:39.219Z
---

# x-ac0c4b70 — Bind npm benchmarks to the current public receipt across Git releases

## goal

Stage and run benchmarks using the exact SDK and core associated with the ledger's current npm publication receipt, preserving its independent annotated tags, archive and worker integrity after newer Git releases.

## why

Hosted benchmark refresh 49339445948 rejects public yampdf 0.11.6 because the newer Git release v0.24.0 advanced its source tag before any corresponding npm publication. The unrelated Git release then blocks the next certified promotion.

## non-goals

- Changing npm registry state or moving existing tags.
- Weakening release check gates or package and worker integrity checks.

## slices

- global_gate: none

### S1 — Reuse exact public release identity in benchmark acquisition and execution
- **Status**: review
- **Files**: `.github/workflows/benchmarks.yml`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/package/npm-worker-input.service.ts`, `new:tools/scripts/benchmark-artifacts/public-npm-identity.spec.ts`, `CHANGELOG.md`
- **Gate**: type
- **Decisions**: Validate current npm identity against the publication ledger and its actual annotated project and component tags. Read the core and TypeScript versions recorded by the exact published Git revision. Use the same verifier before downloading and before executing an installed archive. Keep digest, size, GitHub workflow receipt and worker manifest checks. Fetch project tags in the hosted checkout.
- acceptance:
  - "`bun test tools/scripts/benchmark-artifacts/public-npm-identity.spec.ts` proves that a newer Git release does not invalidate a still-current published receipt, while swapped tags, commits, versions and workflow identities fail."
  - "`bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke` resolves the actual public v0.11.6 receipt with v0.24.0 already recorded locally, and `bun run validate` and `bun run typecheck` pass."
- shipped-in: `22fdf5840551`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/benchmark-artifacts/public-npm-identity.spec.ts` proves that a newer Git release does not invalidate a still-current published receipt, while swapped tags, commits, versions and workflow identities fail.
- `bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke` resolves the actual public v0.11.6 receipt with v0.24.0 already recorded locally, and `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":254867,"agent":"gpt-6-luna","at":"2026-12-14T17:13:43.839Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-ac0c4b70-all-G2/public-npm-benchmark-identity","wallMs":254867}
