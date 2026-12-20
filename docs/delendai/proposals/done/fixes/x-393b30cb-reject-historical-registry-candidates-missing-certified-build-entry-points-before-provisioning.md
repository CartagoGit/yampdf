---
id: x-393b30cb
title: "Reject historical registry candidates missing certified build entry points before provisioning"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:32:24.035Z
shipped-in:
  - "a0f947da7e7fbbacb0bc7e8b18cbe9133020e49d"
---

# x-393b30cb — Reject historical registry candidates missing certified build entry points before provisioning

## goal

An exact historical release that predates required tooling fails with an actionable diagnostic before any toolbox, dependency or native build work.

## why

Archived x-ac9852ab acceptance remains applicable. The current registry candidate workflow validates promotion and commit, then installs tools and builds an exact historical checkout. Apart from Python worker detection, required shared stage/verify and npm native preparer paths are never checked in the verified commit before build. The current source has the paths but earlier tagged trees may not; this costs unnecessary hosted build time and obscures the actual issue.

## non-goals

- Do not publish to any registry or rebuild historical tags with substituted modern source.
- Do not change existing artifact receipt verification or permissions.

## slices

- global_gate: none

### S1 — Check exact candidate tooling at the promotion provenance boundary
- **Status**: done
- **Files**: `.github/workflows/registry-candidate.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: After verified promotion provenance, use `git cat-file -e` for required shared tooling at exact commit before setup-node/Rust, toolbox and dependency preparation. Check native npm preparer only for TS, select existing component-specific paths where needed, give clear path/commit diagnostics and retain the exact checkout for actual builds. Assert command ordering and required branches using existing workflow audit; no second workflow.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`; prove current certified commit passes, a historical certified tree missing the stage or npm preparer fails before build, and non-TS candidates require only their actual shared tooling. Existing archive/digest/offline verification remains green."
- ledger: {"activeMs":100555,"agent":"gpt-6.2-sol","at":"2026-12-20T06:37:12.555Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-393b30cb-S1/reject-historical-registry-candidates-missing","wallMs":100555}
- shipped-in: `a0f947da7e7f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at a0f947da7e7f, validate exit 0 and tests 43/44 claimed, no recorded run cited; acceptance 1/1: (1) Independent exact-source workflow audit PASS and validate PASS. Targeted registry suites: 43 pass, 1 conditional Maven rehearsal skip, 0 fail, 112 assertions. … — Independent Luna review of exact two-file historical registry preflight revision a0f947da7e7fbbacb0bc7e8b18cbe9133020e49d on canonical 82689b640e54a7f517f57f93672ad06e2e6f286f. No registry action or dispatch.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`; prove current certified commit passes, a historical certified tree missing the stage or npm preparer fails before build, and non-TS candidates require only their actual shared tooling. Existing archive/digest/offline verification remains green.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:32:32.707Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-393b30cb-all/work"}
