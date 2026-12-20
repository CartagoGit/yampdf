---
id: c-26619855
title: "Prepare the YamPdf 0.36.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T08:18:19.868Z
shipped-in:
  - "d09f36a0039de7d17c2e14b3a06f97bf40366d47"
---

# c-26619855 — Prepare the YamPdf 0.36.0 pre-alpha release candidate

## goal

Generate the numeric pre-alpha minor from independently reviewed Java APIs, bounded native PDF Pages tree, Preview explicit multi-request 200000-file transport, and verified Go/.NET/Java SDK example discovery.

## why

The deterministic release plan detects new public Java methods and reviewed native and Preview improvements, with v0.35.0 as Git baseline. The candidate must preserve exact historical receipts and receive current exact-head certification before guarded release promotion. The reviewed Java Windows receipt correction x-268a4d43 passed exact native-consumer run 50598171455 on all five platforms, including installed Windows JDK17 and the >260-character destination. Local and hosted proofs are verified for the relevant reviewed product source; the release candidate itself still needs exact hosted PR and candidate native evidence. Multi-request Preview source f-aa63255c S2 delivered exact 6c3a1720, empirical 200000-file above-cap browser test 747 assertions and full independent semantic oracle passed; generated compiled SDK examples f-f22fa4ed have actual 16 offline executions independently checked. Include only after genuine independent review closes and rerun deterministic plan on exact final canonical head.

## non-goals

- Do not advance the lifecycle stage, publish a tag, deploy Pages, or merge to main while preparing versions.
- Do not alter historical release receipts or publish other registries.

## slices

- global_gate: none

### S1 — Regenerate version manifests and changelogs for reviewed deliveries
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use normal deterministic release engine with no prerelease flag, exact Git v0.35.0 baseline and final reviewed develop. Generate component notes and compatibility versions from the single registry. Preserve Git/npm receipt history and require exact candidate certification before promotion. Keep remaining runtime and certification work in isolated units during candidate freeze. Verify exact Windows and other native consumer evidence at the release candidate before promotion when its version changes trigger the existing workflow.
- acceptance:
  - "Run `bun run release:plan --json` on final reviewed canonical develop; verify v0.35.0 baseline, pre-alpha, project 0.36.0, candidate npm 0.15.1, Java 0.3.0 and Preview 0.7.1 without blockers."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts` twice, compare entire generated diff, verify historical Git and npm receipts unchanged, and verify expected generated component manifests and changelogs."
  - "Run `bun run validate`, `bun run typecheck` and `bun test tools/scripts/release/engine/tests --bail` on exact generated candidate."
- ledger: {"activeMs":96519,"agent":"gpt-6.2-sol","at":"2026-12-20T08:30:04.519Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-26619855-S1/prepare-the-yampdf-0-36-0-pre-alpha-release","wallMs":96519}
- shipped-in: `d09f36a0039d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at d09f36a0039d, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) release:plan exited 0 with baseline 0.35.0 pre-alpha, project 0.36.0, TS/npm 0.15.1, Java 0.3.0, Preview 0.7.1 and no blockers; generated plan target is exact … (2) prepare.script.ts ran twice successfully; both runs left the worktree clean and generated manifests/state/changelogs were byte-idempotent, with no historical r… (3) release engine tests passed 208/208 with 1240 assertions; bun run typecheck and bun run validate exited 0 — Independent Luna release review of exact generated candidate; no registry, deployment, or release publication performed.

## acceptance

- Run `bun run release:plan --json` on final reviewed canonical develop; verify v0.35.0 baseline, pre-alpha, project 0.36.0, candidate npm 0.15.1, Java 0.3.0 and Preview 0.7.1 without blockers.
- Run `bun tools/scripts/release/engine/prepare.script.ts` twice, compare entire generated diff, verify historical Git and npm receipts unchanged, and verify expected generated component manifests and changelogs.
- Run `bun run validate`, `bun run typecheck` and `bun test tools/scripts/release/engine/tests --bail` on exact generated candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T08:18:28.170Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-26619855-all/work"}
