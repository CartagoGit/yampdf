---
id: f-dde7512d
title: "Prepare the first independently versioned Ruby gem for certified release"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:59:36.913Z
shipped-in:
  - "cc602541f62d"
---

# f-dde7512d — Prepare the first independently versioned Ruby gem for certified release

## goal

Qualify the first release-versioned yampdf gem and publish language-specific documentation from the same package source and intended RubyGems identity.

## why

The approved Ruby SDK rehearsal has no release-engine component version, public Ruby documentation or install receipt. Alpha admission requires the exact published gem and its ordinary consumer evidence.

## non-goals

- No registry write, OIDC token exchange, owner-account action or production deployment in this preparation unit.
- Do not claim public availability from the local rehearsal or assign a second package name.

## slices

- global_gate: none

### S1 — Compute an independent first Ruby version from the shared Release Engine
- **Status**: done
- **Files**: `releases/components.json`, `releases/state.json`, `releases/compatibility.json`, `releases/distribution.json`, `tools/scripts/release/engine/surface.analyzer.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`, `tools/scripts/validate/validate.script.ts`, `docs/distribution.md`, `docs/planning/support-matrix.json`, `new:product/yampdf/bindings/ruby/api.snapshot.json`, `new:product/yampdf/bindings/ruby/lib/yampdf/worker-assets.json`, `product/yampdf/bindings/ruby/CHANGELOG.md`, `CHANGELOG.md`, `libs/package-downloads/downloads.registry.ts`, `tools/scripts/package/ruby-registry-candidate.script.ts`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Build on the staged Ruby adapter from f-4456881a after it lands. Enable an independent ledger-versioned Ruby component and ruby/v tag. Use the existing first-release policy and version projection. Keep the staging-only catalog authorization false and protect rehearsal inputs against mismatched component version, exact source and worker.
Exercise the version and tag projection using fixture commits for the SDK and its exact staged catalog. Keep the candidate build and immutable registry metadata verification in the existing Ruby delivery unit, which owns those files and must land before enabling the component.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json` twice in an isolated candidate to observe a nonzero first Ruby version, its own tag, no unrelated SDK version changes, and unchanged public receipts."
  - "Run `bun test tools/scripts/release/engine/tests/engine.spec.ts` with Ruby staged, absent and admitted at independent versions. Run `bun run validate`."
- shipped-in: `cc602541f62d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at cc602541f62d, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 2/2: (1) In an isolated clone at the first component-version commit, release:plan reported Ruby currentVersion 0.0.0, nextVersion 0.1.0, rule first-git-release, and rub… (2) engine.spec.ts passed 34/34 including staged, absent and admitted Ruby cases; ruby-registry-candidate.spec.ts passed 6/6 including exact pinned worker-manifest… — Approved. The versioned candidate derives its worker-manifest pin from the admitted source commit, rejects missing or byte-different pins, and the local rehearsal remains registry-write-disabled.

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json` twice in an isolated candidate to observe a nonzero first Ruby version, its own tag, no unrelated SDK version changes, and unchanged public receipts.
- Run `bun test tools/scripts/release/engine/tests/engine.spec.ts` with Ruby staged, absent and admitted at independent versions. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1664182,"agent":"gpt-6.2-sol","at":"2026-12-27T22:59:46.818Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-dde7512d-all/ruby-first-certified-version","wallMs":4690182}
