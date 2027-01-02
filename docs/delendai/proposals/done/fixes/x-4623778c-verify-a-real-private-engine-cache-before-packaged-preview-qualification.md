---
id: x-4623778c
title: "Verify a real private engine cache before packaged Preview qualification"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T17:27:29.063Z
shipped-in:
  - "98550448b"
---

# x-4623778c — Verify a real private engine cache before packaged Preview qualification

## goal

Remove the symlink rejected by native private-cache verification, and fail before packaging when the ensured engine activation is invalid.

## why

Npm OIDC run50653240980 failed real packaged Preview activation because preview-sdk-proof.yml linked the private engine root to a source checkout. Native user_cache_service correctly rejects that symlink. Existing native verification must succeed on a real cache directory, and the engine path must come from verified output rather than a platform-specific hardcoded path.

## non-goals

- No native verification weakening, unsafe cache flags, raw executable-only copy, hardcoded browser path, new toolbox image or host install.
- No live browser/Cargo build, package install/publication or registry mutation during local tests. No canonical delivery before G17.
- No ad-hoc version bump: prepare-npm-candidate is already a declared TS production input, so Release Engine selects any required patch mechanically. Preserve other held units.

## slices

- global_gate: none

### S1 — Copy and verify real Preview activation and make npm preparation fail fast
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/prepare-npm-candidate.script.ts`, `new:tools/scripts/package/prepare-npm-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Copy the already prepared full engine activation directory with its record/modes into a previously absent real workspace cache; refuse existing directories/symlinks rather than deleting user data. Native fetch-engine verify then validates that workspace activation; derive the later --engine argument from successful JSON output through a dedicated workflow environment variable, not a hardcoded path or YAMPDF_ENGINE override. Preserve the source cache for SDK rehearsals. Add immediate native verify after ensure in prepare-npm-candidate before registry candidate receipt creation. Make the existing command runner import-safe and injectable only for focused no-build tests, preserving CLI exit semantics. No trust bypass or pin change. These are actual package preparation inputs, so use normal planning rather than editing version literals. Keep source held and report concrete patch before release.
- acceptance:
  - "Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/package/release-metadata.spec.ts --bail`; injected command tests prove native verification follows ensure, precedes packaging, and failure/missing inputs start no subsequent package build; no real install/build/download."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`; inspect workflow real-directory copy and native-derived engine path. Existing native trust verification remains authoritative."
  - "Run `bun tools/scripts/ci/workflows.script.ts`; retain the repository workflow structural/security audit. Do not invoke hosted/native builds locally; real final qualification is the normal next certified workflow after coordinated release."
- shipped-in: `e1426ea528d2`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 98550448b, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) review inspected prepare-candidate tests covering ensure/verify/receipt order, verification error and missing worker; 6 tests/26 assertions reported passing. (2) typecheck, validate and diff-check reported green; workflow refuses existing destination, copies real cache, native-verifies, exports absolute path. (3) workflow structural/security audit reported pass; no hosted build run locally. — Independent review: real cache copy, native verify JSON-derived path; focused tests 6/6; typecheck validate workflow audit green per implementer. Failure paths stop receipt; no symlink or hardcoded path.

## acceptance

- Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/package/release-metadata.spec.ts --bail`; injected command tests prove native verification follows ensure, precedes packaging, and failure/missing inputs start no subsequent package build; no real install/build/download.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`; inspect workflow real-directory copy and native-derived engine path. Existing native trust verification remains authoritative.
- Run `bun tools/scripts/ci/workflows.script.ts`; retain the repository workflow structural/security audit. Do not invoke hosted/native builds locally; real final qualification is the normal next certified workflow after coordinated release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":619623,"agent":"gpt-6.1-sol","at":"2026-12-20T17:27:35.986Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-4623778c-all-G5/preview-real-engine-cache","wallMs":619623}
