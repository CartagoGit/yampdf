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
shipped-in:
  - "5502683129b63b63c91f85c3fd272b6e2c4ef959"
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
- **Status**: done
- **Files**: `new:.github/workflows/pr.yml`, `new:.github/workflows/nightly.yml`, `new:.github/workflows/release.yml`, `new:tools/scripts/ci/workflows.script.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: lint
- **Decisions**: Delivered: new .github/workflows/{pr,nightly,release}.yml + tools/scripts/ci/workflows.script.ts audit; validate.yml retired; checkWorkflows gate. PyYAML parse proof: 3 workflows, jobs enumerated. CI audit PASS (surface filter, aggregator, cron, matrix, dispatch-only, no publication). Commits in unit. Gates validate 0 tsc 0.
- acceptance:
  - "`bun run validate` exits 0 and parses every .github/workflows/*.yml as valid YAML; `bun tools/scripts/ci/workflows.script.ts` exits 0 auditing: PR workflow has paths-filter job selection (docs/core/bindings surfaces) + always-on aggregator; nightly has schedule cron + declared-matrix jobs + package smoke; release workflow is workflow_dispatch only (owner-gated) and builds TAR + checksums + smoke; no workflow publishes to any registry"
- shipped-in: `747a18bcbc1a`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: glm-4.6
- review-log: requested_changes by claude-opus-4.5 — Structural verification ALL PASS in review worktree: 3 workflows present (pr/nightly/release), validate.yml absent; PyYAML safe_load exit 0 (jobs: pr=changes/gate/core-suite/bindings-tier1/preview-suite/ci, nightly=tier1-matrix/package-smoke/bench/nightly-aggregate, release=release-dry-run); bun tools/scripts/ci/workflows.script.ts exit 0 (8 ok lines, AUDIT PASS); negative proof: injected 'npm publish' into release.yml -> audit exit 1 FAIL publication line, restored -> exit 0 PASS; bun run validate exit 0 (30 ok incl. tiered workflows line); bunx tsc --noEmit exit 0; pr.yml surface if-conditions/always() aggregator treating skipped as pass/cancel-in-progress confirmed; nightly ubuntu-latest only, cron 30 3 * * *, matrix [bun,node,python,php]; release workflow_dispatch-only with version input, version-consistency, license inventory, no publish step. BLOCKER (functional regression vs retired validate.yml): no workflow builds the yampdf-toolbox Docker image. Old validate.yml:45-46 had 'Build toolbox image ... bun tools/scripts/toolbox/toolbox.script.ts build'. New pr.yml bindings-tier1 runs bun run test:worker (worker-parity.script.ts:51 docker-runs yampdf-toolbox directly, hard-fails if missing) and nightly.yml tier1-matrix php leg docker-runs yampdf-toolbox — neither builds it, and no invoked script (build/fetch-engine/validate/package/smoke) builds it. The image is unpublished (docs/quality.md:56 admits 'the toolbox image is not published'), so on fresh GitHub-hosted runners every PHP leg fails 'Unable to find image yampdf-toolbox:latest locally' -> any core/bindings/tools PR goes red and nightly is never green, contradicting the acceptance claim that nightly 'covers the declared matrix'. Static audit cannot catch this (it checks structure only). Fix: add '- run: bun tools/scripts/toolbox/toolbox.script.ts build' before PHP consumers in pr.yml bindings-tier1 and nightly.yml tier1-matrix (php leg), and extend workflows.script.ts to audit that any workflow docker-running yampdf-toolbox builds it first.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Reviewer findings fixed at 5ccb51a8: toolbox build in all 3 consumer workflows + audit rule 4b with negative proof; quality.md contradiction resolved (nightly implemented, only security scanning deferred)
- review-log: approved by glm-4.6 — verified at 5502683129b6, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) Round-2 fresh reviewer glm-4.6 in worktree at 5502683: validate exit 0 (30 ok lines incl. tiered workflows), PyYAML safe_load exit 0 (pr=changes/gate/core-suit…

### S2 — Retire the monolithic validate.yml; docs describe the tiered CI honestly
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `docs/quality.md`, `docs/planning/06-quality-ci.md`, `docs/planning/support-matrix.json`
- **Gate**: lint
- **Decisions**: quality.md tiered-CI section (four levels, honest deferrals); 06-quality-ci.md implemented note; support-matrix.json ciTiers (pr/nightly/release/unverified). Gates validate PASS audit PASS.
- acceptance:
  - "`bun run validate` exits 0; the old validate.yml is replaced by the tiered set (no duplicate always-on core-suite on every PR); docs/quality.md CI section describes the four levels truthfully (what runs, what is deferred); support-matrix.json drives the nightly matrix declaration (Tier-1 linux-x64 only, macOS/Windows marked unverified)"
- shipped-in: `747a18bcbc1a`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: glm-4.6
- review-log: requested_changes by claude-opus-4.5 — Verified in review worktree: docs/quality.md Tiered CI (S12) section, 06-quality-ci.md Implemented note, support-matrix.json ciTiers (pr/nightly/release/unverified, valid JSON), bun run validate exit 0 with workflows ok line — all present. BLOCKER (honesty acceptance violated): quality.md 'Deferred honestly' still contains the bullet '- **Nightly matrix / security scanning / scheduled comparable benchmarks**.' (line 58) while the new Tiered CI section 25 lines above documents nightly.yml (cron + matrix + bench) as implemented. The section contradicts itself; nightly matrix and scheduled benchmarks are no longer deferred (security scanning still is). Fix: narrow that bullet to security scanning only. SECOND FINDING (functional regression, S1 workflows but breaks the S2 doc claim): no workflow builds the yampdf-toolbox image — retired validate.yml line 46 ran 'bun tools/scripts/toolbox/toolbox.script.ts build'; pr.yml bindings-tier1 runs bun run test:worker and nightly.yml tier1-matrix php leg runs 'docker run ... yampdf-toolbox' without any build step, and no invoked script builds the image (worker-parity.script.ts docker-runs it directly). On fresh GitHub runners the image is unpublished (quality.md line 56 admits this), so PHP legs will fail 'Unable to find image locally'. The quality.md claim 'worker-parity with PHP in the toolbox' is therefore not truthful about what runs in CI. Fix: add a toolbox build step before PHP consumers in pr.yml and nightly.yml (or document honestly that PHP CI is deferred). Evidence: grep 'toolbox\|docker build' across new workflows = no build; old validate.yml:45-46 present pre-merge.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Reviewer findings fixed at 5ccb51a8: toolbox build in all 3 consumer workflows + audit rule 4b with negative proof; quality.md contradiction resolved (nightly implemented, only security scanning deferred)
- review-log: approved by glm-4.6 — verified at 5502683129b6, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) Round-2 fresh reviewer glm-4.6 at 5502683: bun run validate exit 0 (30 ok lines incl. tiered workflows present line); .github/workflows contains exactly pr/nig…

## acceptance

- `bun run validate` exits 0 and parses every .github/workflows/*.yml as valid YAML; `bun tools/scripts/ci/workflows.script.ts` exits 0 auditing: PR workflow has paths-filter job selection (docs/core/bindings surfaces) + always-on aggregator; nightly has schedule cron + declared-matrix jobs + package smoke; release workflow is workflow_dispatch only (owner-gated) and builds TAR + checksums + smoke; no workflow publishes to any registry
- `bun run validate` exits 0; the old validate.yml is replaced by the tiered set (no duplicate always-on core-suite on every PR); docs/quality.md CI section describes the four levels truthfully (what runs, what is deferred); support-matrix.json drives the nightly matrix declaration (Tier-1 linux-x64 only, macOS/Windows marked unverified)
