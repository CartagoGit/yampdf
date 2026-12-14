---
id: f-6da5194d
title: "Retain independent benchmark comparisons across SDKs and providers"
kind: feat
status: done
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:10:01.870Z
shipped-in:
  - "af95757b4132"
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
- **Status**: done
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/tests/studio.spec.ts`, `libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts`, `libs/benchmark-contract/artifacts/refresh.service.ts`, `libs/benchmark-contract/artifacts/verify.service.ts`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `tools/scripts/benchmark-artifacts/verify.script.ts`, `tools/scripts/benchmark/run.script.ts`, `new:tools/scripts/benchmark-artifacts/tests/fixtures/legacy-hosted-manifest.json`, `new:tools/scripts/benchmark-artifacts/tests/fixtures/legacy-hosted-attempt.json`
- **Gate**: e2e
- **Decisions**: Use a canonical comparison slot derived from validated participant, language, operation, semantic, comparable resource, measured environment/platform and source-trust identities. Versions and exact input/toolbox digests identify an individual plan, while slot identity lets a compatible successor replace only its own current pointer. Bound retention without evicting current records from unrelated slots. Explicitly support legacy schema-1 artifacts and preserve their original plan and attempt digest linkage. Read legacy artifacts to validate their evidence before an explicit new manifest schema writes a fresh receipt, without rewriting historical published archives. Expose one authoritative current-state projection to both CLI and Studio; preserve locale, theme and other query state. Reuse the existing pinned offline Python ordered-memory benchmark runner, its immutable wheel and worker admission, and its seeded paired attempts. Keep candidate and public registry identities explicit, obtain package identity from the admitted distribution receipt, and validate both participants' observations against invocation, input, output and independent oracle receipts before promoting a slot. Preserve rendering and warm-session data as separate typed profiles and keep other languages available for the same adapter contract when evidence is admitted.
- acceptance:
  - "`bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts apps/benchmarks/tests/studio.spec.ts --bail` verifies distinct slots at the same workload ID, independent promotion, failure and idempotence; rejects conflicting keys and tests retention and the legacy real hosted manifest digest and attempt linkage."
  - "`bun run validate` and `bun run typecheck` exit zero."
  - "`bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke` accepts an actual newly built Python/pypdf artifact alongside the previously certified JavaScript/pdf-lib artifact and rejects relabelled source, substituted wheel or mismatched individual samples."
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @7cdd708
- ledger: {"activeMs":399196,"agent":"gpt-6-luna","at":"2026-12-14T16:16:26.196Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-6da5194d-S1/benchmark-comparison-slots","wallMs":2804196}
- shipped-in: `adc52c70f27a`
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @7cdd708
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @7cdd708
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @7cdd708
- review-log: approved by deepseek-v4.1-flash — verified at af95757b4132, validate exit 0 and tests 23/24 claimed, no recorded run cited; acceptance 3/3: (1) ran once in G13: exit 0, 23 pass / 0 fail across 24 tests loaded in 2 files (one explicit skip in the suite); cases include independent language/source slots, … (2) ran each once in G13 after af95757b4132: both exit 0; validate ended in validate: PASS and typecheck completed bun x tsc --noEmit with no diagnostics. (3) provisioned the default .cache/yampdf/benchmark-refresh-local from retained verified local benchmark evidence, then ran the exact command: exit 0, status verif… — Re-approved on af95757b4132, the newer merge delivery that changed S1-declared files. It descends from adc52c70f27a and is the merge of S2 on develop; the earlier approval attempt at adc52c70f27a was correctly refused by the stale-delivery guard.

### S2 — Refresh verified comparisons independently and surface their real provenance
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `.github/workflows/benchmarks.yml`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/benchmarks.spec.ts`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/tests/studio.spec.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`
- **Gate**: e2e
- **Decisions**: Refresh each measured SDK lane from its installed artifacts with independent success, unavailable and last-known-verified states. Keep workflow evidence immutable and registry/deployment permissions read-only. In Studio, use concise localized workload and profile display labels while preserving canonical IDs, comparison keys, versions and source in the link and evidence. Keep measurement cards reachable from the first view by compacting the intro and selector header. Retain the shared app theme, keyboard access and reduced-motion behavior.
- acceptance:
  - "`bun test apps/docs/tests/benchmarks.spec.ts --bail` verifies independent real JS and Python selection, truthful provenance, canonical links and readable localized controls at EN1440 and ES390. The first measured summary is visible in each initial viewport and neither has horizontal overflow."
  - "`bun run benchmarks -- --check` verifies the same multi-slot snapshot as the hosted Docs site and preserves independent last-known-verified comparisons for failed refreshes."
- criterion-evidence: 1 pass apps/docs/tests/benchmarks.spec.ts @2da099b
- ledger: {"activeMs":172832,"agent":"gpt-6-luna","at":"2026-12-14T18:04:37.832Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-6da5194d-S2/benchmark-studio-localized-lanes","wallMs":6143832}
- shipped-in: `d32a1aba263e`
- criterion-evidence: 1 pass apps/docs/tests/benchmarks.spec.ts @2da099b
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass apps/docs/tests/benchmarks.spec.ts @2da099b
- criterion-evidence: 1 pass apps/docs/tests/benchmarks.spec.ts @2da099b
- review-log: approved by deepseek-v4.1-flash — verified at af95757b4132, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) ran once in G13: exit 0, 1 pass / 0 fail; the test exercised EN1440 and ES390, independent JS/Python selection, source/provenance text, canonical workload/comp… (2) ran once in G13: exit 0; JSON output showed verified status, JavaScript and Python multi-slot current/comparable records, independent laneAttempts for Python m… — Verified at af95757b4132, the merge delivery of S2 and the S1 re-delivery. It includes d32a1aba263e test repair and is ancestor of the G13 worktree HEAD.

## acceptance

- `bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts apps/benchmarks/tests/studio.spec.ts --bail` verifies distinct slots at the same workload ID, independent promotion, failure and idempotence; rejects conflicting keys and tests retention and the legacy real hosted manifest digest and attempt linkage.
- `bun run validate` and `bun run typecheck` exit zero.
- `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke` accepts an actual newly built Python/pypdf artifact alongside the previously certified JavaScript/pdf-lib artifact and rejects relabelled source, substituted wheel or mismatched individual samples.
- `bun test apps/docs/tests/benchmarks.spec.ts --bail` verifies independent real JS and Python selection, truthful provenance, canonical links and readable localized controls at EN1440 and ES390. The first measured summary is visible in each initial viewport and neither has horizontal overflow.
- `bun run benchmarks -- --check` verifies the same multi-slot snapshot as the hosted Docs site and preserves independent last-known-verified comparisons for failed refreshes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T15:10:06.073Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-6da5194d-all-G2/benchmark-comparison-slots"}
