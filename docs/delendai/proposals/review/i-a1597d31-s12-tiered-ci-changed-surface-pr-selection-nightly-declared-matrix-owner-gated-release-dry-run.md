---
id: i-a1597d31
title: "S12 tiered CI: changed-surface PR selection, nightly declared matrix, owner-gated release dry-run"
kind: infra
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T22:31:55.728Z
last-transition-id: a6b2c155-c67c-4d7e-9daa-afd3f39930a2
last-correlation-id: a6b2c155-c67c-4d7e-9daa-afd3f39930a2
last-transition-from: in-progress
last-transition-at: 2026-12-03T22:37:03.165Z
---

# i-a1597d31 — S12 tiered CI: changed-surface PR selection, nightly declared matrix, owner-gated release dry-run

## goal

S12 tiered CI per docs/planning/06-quality-ci.md: PR workflow selects jobs by changed surface (docs-only never compiles Rust), core/ABI changes expand to all Tier-1 consumers, always-on aggregator for branch protection; nightly workflow covers the declared support matrix + package smoke + benchmarks; release dry-run produces the TAR + SHA256SUMS + install smoke. No Cartesian explosion, no giant Docker; engine cached; publication stays owner-gated.

## why

Roadmap S12 (docs/planning/06-quality-ci.md four-level table): one declarative support matrix drives job generation; docs-only changes never compile Rust; core/ABI changes expand to Tier-1 consumers; always-on aggregator for branch protection; nightly covers declared combinations only; release dry-run with artifacts; publication owner-gated. The current validate.yml runs the full core-suite on every PR regardless of surface.

## non-goals

- No registry publication (owner-gated)
- No macOS/Windows native runners yet (declared unverified)
- No engine version change
- No visual-regression baselines (deferred honestly in quality.md)

## slices

- global_gate: none

### S1 — Tiered workflows: pr.yml (changed-surface selection + aggregator), nightly.yml (matrix + smoke), release.yml (owner-gated dry-run)
- **Status**: review
- **Files**: `new:.github/workflows/pr.yml`, `new:.github/workflows/nightly.yml`, `new:.github/workflows/release.yml`, `new:tools/scripts/ci/workflows.script.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: lint
- **Decisions**: Delivered: new .github/workflows/{pr,nightly,release}.yml + tools/scripts/ci/workflows.script.ts audit; validate.yml retired; checkWorkflows gate. PyYAML parse proof: 3 workflows, jobs enumerated. CI audit PASS (surface filter, aggregator, cron, matrix, dispatch-only, no publication). Commits in unit. Gates validate 0 tsc 0.
- acceptance:
  - "`bun run validate` exits 0 and parses every .github/workflows/*.yml as valid YAML; `bun tools/scripts/ci/workflows.script.ts` exits 0 auditing: PR workflow has paths-filter job selection (docs/core/bindings surfaces) + always-on aggregator; nightly has schedule cron + declared-matrix jobs + package smoke; release workflow is workflow_dispatch only (owner-gated) and builds TAR + checksums + smoke; no workflow publishes to any registry"
- review-state: in_review
- review-implementer: qwen-4-max
- shipped-in: `747a18bcbc1a`

### S2 — Retire the monolithic validate.yml; docs describe the tiered CI honestly
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `docs/quality.md`, `docs/planning/06-quality-ci.md`, `docs/planning/support-matrix.json`
- **Gate**: lint
- **Decisions**: quality.md tiered-CI section (four levels, honest deferrals); 06-quality-ci.md implemented note; support-matrix.json ciTiers (pr/nightly/release/unverified). Gates validate PASS audit PASS.
- acceptance:
  - "`bun run validate` exits 0; the old validate.yml is replaced by the tiered set (no duplicate always-on core-suite on every PR); docs/quality.md CI section describes the four levels truthfully (what runs, what is deferred); support-matrix.json drives the nightly matrix declaration (Tier-1 linux-x64 only, macOS/Windows marked unverified)"
- shipped-in: `747a18bcbc1a`
- review-state: changes_requested
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: requested_changes by claude-opus-4.5 — Verified in review worktree: docs/quality.md Tiered CI (S12) section, 06-quality-ci.md Implemented note, support-matrix.json ciTiers (pr/nightly/release/unverified, valid JSON), bun run validate exit 0 with workflows ok line — all present. BLOCKER (honesty acceptance violated): quality.md 'Deferred honestly' still contains the bullet '- **Nightly matrix / security scanning / scheduled comparable benchmarks**.' (line 58) while the new Tiered CI section 25 lines above documents nightly.yml (cron + matrix + bench) as implemented. The section contradicts itself; nightly matrix and scheduled benchmarks are no longer deferred (security scanning still is). Fix: narrow that bullet to security scanning only. SECOND FINDING (functional regression, S1 workflows but breaks the S2 doc claim): no workflow builds the yampdf-toolbox image — retired validate.yml line 46 ran 'bun tools/scripts/toolbox/toolbox.script.ts build'; pr.yml bindings-tier1 runs bun run test:worker and nightly.yml tier1-matrix php leg runs 'docker run ... yampdf-toolbox' without any build step, and no invoked script builds the image (worker-parity.script.ts docker-runs it directly). On fresh GitHub runners the image is unpublished (quality.md line 56 admits this), so PHP legs will fail 'Unable to find image locally'. The quality.md claim 'worker-parity with PHP in the toolbox' is therefore not truthful about what runs in CI. Fix: add a toolbox build step before PHP consumers in pr.yml and nightly.yml (or document honestly that PHP CI is deferred). Evidence: grep 'toolbox\|docker build' across new workflows = no build; old validate.yml:45-46 present pre-merge.

## acceptance

- `bun run validate` exits 0 and parses every .github/workflows/*.yml as valid YAML; `bun tools/scripts/ci/workflows.script.ts` exits 0 auditing: PR workflow has paths-filter job selection (docs/core/bindings surfaces) + always-on aggregator; nightly has schedule cron + declared-matrix jobs + package smoke; release workflow is workflow_dispatch only (owner-gated) and builds TAR + checksums + smoke; no workflow publishes to any registry
- `bun run validate` exits 0; the old validate.yml is replaced by the tiered set (no duplicate always-on core-suite on every PR); docs/quality.md CI section describes the four levels truthfully (what runs, what is deferred); support-matrix.json drives the nightly matrix declaration (Tier-1 linux-x64 only, macOS/Windows marked unverified)
