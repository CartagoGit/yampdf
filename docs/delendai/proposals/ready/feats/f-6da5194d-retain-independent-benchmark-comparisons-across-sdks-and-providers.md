---
id: f-6da5194d
title: "Retain independent benchmark comparisons across SDKs and providers"
kind: feat
status: ready
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:10:01.870Z
---

# f-6da5194d — Retain independent benchmark comparisons across SDKs and providers

## goal

Publish independently verified benchmark evidence for each supported SDK and comparator, with reproducible versioned artifacts available to the existing localized Benchmarks Studio and CLI.

## why

The current manifest stores exactly one current plan per workload ID. The persisted state transition probe benchmark-comparison-slot-collision.json proves that adding a Python plan for the same ordered merge workload as JavaScript keeps the JavaScript record in history but replaces its current pointer. The hosted refresh currently pins a single JavaScript lane, even though offline runs already exist for Python, PHP, and rendering. Expanding refresh without separating comparison identity would silently present valid measurements as superseded.

## non-goals

- Publishing SDK packages, deploying Docs, or changing the archived results of historical JavaScript executions.
- Claiming a Python or PHP registry publication before its immutable receipt exists.
- Collapsing different operation, resource, source trust, host environment, or semantic profiles into a single comparison.

## slices

- global_gate: none

### S1 — Preserve independent comparison slots and admit installed Python evidence
- **Status**: pending
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/tests/studio.spec.ts`, `libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts`, `libs/benchmark-contract/artifacts/refresh.service.ts`, `libs/benchmark-contract/artifacts/verify.service.ts`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `tools/scripts/benchmark-artifacts/verify.script.ts`, `tools/scripts/benchmark/run.script.ts`, `new:tools/scripts/benchmark-artifacts/tests/fixtures/legacy-hosted-manifest.json`, `new:tools/scripts/benchmark-artifacts/tests/fixtures/legacy-hosted-attempt.json`
- **Gate**: e2e
- **Decisions**: Use a canonical comparison slot derived from validated participant, language, operation, semantic, comparable resource, measured environment/platform and source-trust identities. Versions and exact input/toolbox digests identify an individual plan, while slot identity lets a compatible successor replace only its own current pointer. Bound retention without evicting current records from unrelated slots. Explicitly support legacy schema-1 artifacts and preserve their original plan and attempt digest linkage. Read legacy artifacts to validate their evidence before an explicit new manifest schema writes a fresh receipt, without rewriting historical published archives. Expose one authoritative current-state projection to both CLI and Studio; preserve locale, theme and other query state. Reuse the existing pinned offline Python ordered-memory benchmark runner, its immutable wheel and worker admission, and its seeded paired attempts. Keep candidate and public registry identities explicit, obtain package identity from the admitted distribution receipt, and validate both participants' observations against invocation, input, output and independent oracle receipts before promoting a slot. Preserve rendering and warm-session data as separate typed profiles and keep other languages available for the same adapter contract when evidence is admitted.
- acceptance:
  - "`bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts apps/benchmarks/tests/studio.spec.ts --bail` verifies distinct slots at the same workload ID, independent promotion, failure and idempotence; rejects conflicting keys and tests retention and the legacy real hosted manifest digest and attempt linkage."
  - "`bun run validate` and `bun run typecheck` exit zero."
  - "`bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke` accepts an actual newly built Python/pypdf artifact alongside the previously certified JavaScript/pdf-lib artifact and rejects relabelled source, substituted wheel or mismatched individual samples."

### S2 — Refresh verified comparisons independently and surface their real provenance
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `.github/workflows/benchmarks.yml`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/docs/tests/benchmarks.spec.ts`, `apps/benchmarks/src/components/studio-view.component.spec.ts`
- **Gate**: e2e
- **Decisions**: Use pinned installed artifacts and current verified comparator identities in each workflow lane, with an explicit missing or awaiting-verification state for an unavailable distribution. Keep the last proven comparison for any failed lane and preserve healthy ones. Publish only verified immutable workflow evidence; keep registry and deployment permissions read-only. Add new providers via the same adapter contract, with distinct fingerprints by environment/profile and accessible side-by-side measurements. Verify behavior through the actual static Docs artifact without requiring a local service.
- acceptance:
  - "`bun test apps/docs/tests/benchmarks.spec.ts --bail` exercises localized real JavaScript and Python comparison switching in both supported viewport sizes, valid source badges and canonical selection links."
  - "`bun run benchmarks -- --check` verifies the same multi-slot snapshot the hosted Docs site loads, including a failed-candidate lane preserving its last known verified comparison."

## acceptance

- `bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts apps/benchmarks/tests/studio.spec.ts --bail` verifies distinct slots at the same workload ID, independent promotion, failure and idempotence; rejects conflicting keys and tests retention and the legacy real hosted manifest digest and attempt linkage.
- `bun run validate` and `bun run typecheck` exit zero.
- `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke` accepts an actual newly built Python/pypdf artifact alongside the previously certified JavaScript/pdf-lib artifact and rejects relabelled source, substituted wheel or mismatched individual samples.
- `bun test apps/docs/tests/benchmarks.spec.ts --bail` exercises localized real JavaScript and Python comparison switching in both supported viewport sizes, valid source badges and canonical selection links.
- `bun run benchmarks -- --check` verifies the same multi-slot snapshot the hosted Docs site loads, including a failed-candidate lane preserving its last known verified comparison.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T15:10:06.073Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-6da5194d-all-G2/benchmark-comparison-slots"}
