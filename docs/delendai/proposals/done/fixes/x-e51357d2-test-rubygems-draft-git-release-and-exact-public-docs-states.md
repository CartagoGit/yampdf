---
id: x-e51357d2
title: "Test RubyGems draft, Git-release and exact-public Docs states"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:07:43.352Z
shipped-in:
  - "da9f3788dbd33a2a70c44513dc4ffc13ca0b8fb9"
---

# x-e51357d2 — Test RubyGems draft, Git-release and exact-public Docs states

## goal

Keep Docs distribution tests aligned with RubyGems draft, tagged-but-unpublished, and exact-public package states after the v0.55.1 Git release.

## why

Follow-up to x-7ed8e5fc. Exact hosted Docs run 52393352724 shows that a carried Ruby 0.1.4 with a Git tag and no matching public receipt correctly resolves to a source installation with the exact GitHub Release URL. The tests currently assume that every carried-but-unpublished Ruby version is local and fail to assert the source state or its rendered link behavior.

## non-goals

- No product or release-engine behavior changes.
- No registry publication, deployment, or release changes.

## slices

- global_gate: none

### S1 — Cover Ruby draft, Git-released and exact-public Docs states
- **Status**: done
- **DependsOn**: [x-7ed8e5fc S1]
- **Files**: `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Use cloned resolver inputs to represent draft, tagged-but-unpublished, and exact-public receipt states. Assert local versus source versus published installation exactly, including the component-release source URL for the tagged state and registry URL/command only for an exact matching publication. Update static Docs assertions to follow the same state and rendered-link behavior. Tests only.
- acceptance:
  - "`bun test apps/docs/tests/ libs/app-shell/tests/ tools/scripts/docs/playground-output.spec.ts --bail` exits 0 for draft, Git-released unpublished, and exact-public RubyGems states in both locales."
  - "`bun run validate` exits 0."
- shipped-in: `20d1454726b7`
- ledger: {"activeMs":73893,"agent":"gpt-6-luna","at":"2026-12-28T22:21:36.893Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-e51357d2-S1/test-rubygems-draft-git-release-and-exact-public","wallMs":73893}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at da9f3788dbd3, validate exit 0 and tests 111/111 claimed, no recorded run cited; acceptance 2/2: (1) Ran the requested Docs, app shell and playground suite with the locked WASM build. All 111 tests passed and 17357 assertions ran, including separate draft, tag… (2) bun run validate exited 0 in the independent review checkout, including the release and compatibility checks. — Reviewed 20d1454726b7 delivered at da9f3788d. The distribution and static build tests check the install command, registry URL, and carried version separately from the publication receipt. No uploads.

## acceptance

- `bun test apps/docs/tests/ libs/app-shell/tests/ tools/scripts/docs/playground-output.spec.ts --bail` exits 0 for draft, Git-released unpublished, and exact-public RubyGems states in both locales.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-28T22:07:52.576Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-e51357d2-all-G2/work"}
