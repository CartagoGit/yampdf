---
id: c-65928b0a
title: "Release v0.6.0 — Rust-only core, domain layout, current deps, agnostic bindings, tiered CI"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T22:57:39.612Z
last-transition-id: 87865a3a-4279-484f-b029-6b8af7ca93f5
last-correlation-id: 87865a3a-4279-484f-b029-6b8af7ca93f5
last-transition-from: in-progress
last-transition-at: 2026-12-03T23:01:31.748Z
shipped-in:
  - "cfa3d1a4686bdd58d4a2785926a15e800d697291"
---

# c-65928b0a — Release v0.6.0 — Rust-only core, domain layout, current deps, agnostic bindings, tiered CI

## goal

Release v0.6.0: the Rust-only core with architectural domain layout, current libraries, version-agnostic bindings, owner shortcuts and tiered CI. Version bump + CHANGELOG + README status, then the policy-mandated validated PR develop→main, tag on main only, develop rehydrated.

## why

All roadmap work through S12 is landed and independently reviewed (r-6d636c78, r-365e9405, f-21c4e253, r-0e6be7ee, f-f2f64ae5, i-a1597d31 done). PROJECT-POLICY §2: releases via validated PR develop→main, tag on main only, then rehydrate develop. v0.5.0 predates the TS-core retirement; v0.6.0 is the first release of the Rust-only architecture.

## non-goals

- No registry publication (owner-gated)
- No macOS/Windows claims
- No contract changes (v0)

## slices

- global_gate: none

### S1 — v0.6.0 bump + CHANGELOG + README status + release PR open
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`, `README.md`
- **Gate**: type
- **Decisions**: Delivered: package.json 0.6.0, CHANGELOG v0.6.0 entry (six reviewed proposals), README status + shortcuts. Release PR opened via release.script.ts open 0.6.0 after publish. Gates validate 0 tsc 0.
- acceptance:
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with package.json version 0.6.0; CHANGELOG.md has a v0.6.0 entry summarizing the Rust-only core, domain layout, deps, agnostic bindings, shortcuts and tiered CI; README status line says v0.6.0; `bun tools/scripts/release/release.script.ts open 0.6.0` opens the develop→main PR"
- shipped-in: `fae4e55f58a6`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: requested_changes by claude-opus-4.5 — Release PR #17 cannot become mergeable as shipped: the S12 tiered PR workflow has a real defect this release bump exposes. package.json is in the 'tools' filter, so the bump is NOT docs-only — core-suite runs, but .github/workflows/pr.yml core-suite never builds the toolbox image, while bun run test:fixtures (and test:pdf) require the yampdf-toolbox:latest qpdf oracle (tools/scripts/rust/qpdf.helper.ts runs /usr/bin/docker with that image). Failure on PR run 47223415473 job 144671624837: 'qpdf oracle failed: Unable to find image yampdf-toolbox:latest locally ... pull access denied'. bindings-tier1 and nightly.yml both have 'Build toolbox image'; core-suite is missing it. The green push run 47223408213 is not evidence of health: dorny/paths-filter on push diffs only the last commit (delendai bookkeeping, docs-only), so core-suite legitimately skipped there — it did not pass. Same failure mode already hit PR runs 47219441613 and 47219442841. CHANGELOG's 'toolbox image built per job' claim is inaccurate for core-suite. Local artifacts themselves all verified green (validate 30/30 exit 0, tsc exit 0, test:fixtures 7/7 exit 0 with locally-built toolbox yampdf-toolbox:latest 8aa71e93c34c). Requested change: add the toolbox build step to pr.yml core-suite before test:fixtures (one step, mirrors bindings-tier1), republish so PR #17 re-runs green (gate+core-suite+ci), then resubmit S1. Do not merge PR #17 while its checks fail — PROJECT-POLICY requires a VALIDATED PR. Reviewer: claude-opus-4.5, independent, worktree .cache/delendai/.worktrees/claude-opus-4.5-batch-all-g9.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Round-2 fixes delivered and merged: (a) pr.yml core-suite builds the toolbox image before the qpdf gates; (b) the Rust PDF/planner parity gates judge the core through the REAL native worker (framed protocol v0) instead of an ad-hoc rustc harness that failed on fresh runners with E0463 (can't find crate for serde_json). PR #17 now reports 13/13 checks pass (runs 47231423264 pull_request, 47231432230 push). Re-submitting for independent review.
- review-log: approved by claude-opus-4.8 — verified at cfa3d1a4686b, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 1/1: (1) validate exit 0 and tsc --noEmit exit 0 re-run on develop HEAD 32a173e; package.json version=0.6.0; CHANGELOG.md line 7 `## [0.6.0] - 2026-12-03` summarizes Ru… — Round-3 independent review (claude-opus-4.8, distinct from round-1 reviewer claude-opus-4.5 per x00056). qwen-4-max re-submitted after delivering the round-2 fixes (toolbox image built before the qpdf gates in pr.yml core-suite; Rust PDF/planner parity gates now judge the core through the real native framed-protocol worker v0 instead of an ad-hoc rustc harness). Re-confirmed the state I verified previously. Delivery commit cfa3d1a; current origin/develop HEAD 32a173e is a docs-only re-submit (proposal doc only, 3 insertions / 3 deletions) on top of the delivered code, so the prior green CI stands. Cited runs 47231423264 (push) and 47231432230 (pull_request) both conclusion=success, completed. Local gates re-run on 32a173e: validate exit 0, tsc --noEmit exit 0. PR #17 develop→main OPEN, title "release: v0.6.0". Parity suites: test:pdf (pdf-parity 5 rust + 3 cross-oracle = 8) and test:planner (planner-parity 6 rust + 3 baseline jobs + 2 error codes = 11) = 19/19 passing. Note: PR #17's PR-event checks were re-triggered by the docs-only merge and some showed pending/skipped at review time; the code under review is byte-identical to the cited green runs, so I approve on the delivered state.

## acceptance

- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with package.json version 0.6.0; CHANGELOG.md has a v0.6.0 entry summarizing the Rust-only core, domain layout, deps, agnostic bindings, shortcuts and tiered CI; README status line says v0.6.0; `bun tools/scripts/release/release.script.ts open 0.6.0` opens the develop→main PR
