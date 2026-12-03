---
id: f-b35709b7
title: "S6: Linux x64 SDK packaging (slim/full TAR), standalone worker resolution, offline readiness"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T06:35:12.548Z
last-transition-id: 69c73c61-db63-487b-a17c-3265e0d03640
last-correlation-id: 69c73c61-db63-487b-a17c-3265e0d03640
last-transition-from: in-progress
last-transition-at: 2026-12-03T06:52:00.235Z
shipped-in:
  - "120f770dad09"
---

# f-b35709b7 — S6: Linux x64 SDK packaging (slim/full TAR), standalone worker resolution, offline readiness

## goal

Roadmap S6 first platform: build yampdf-linux-x64-{version} slim and full TAR distributions containing the compiled worker + core + bindings, license/third-party inventory, checksums; worker resolves its own packaged location (no repo-root assumption); clean install smoke from the extracted TAR with offline readiness (full) and honest ENGINE_UNAVAILABLE (slim without provisioned engine). macOS/Windows deferred honestly (no native runners here).

## why

Roadmap S6: 'Packaging Linux x64... SDK TAR, slim/full — clean installation and offline readiness; compatibility on native runners; license and inventory; honest failures'. S5 bindings resolve paths relative to the repo root; a distributable package must work from any install location.

## non-goals

- No registry publication (permission-gated S8)
- No macOS/Windows claims without native runners (documented deferral)
- No Chrome-for-Testing redistribution in full TAR without license review — full bundles the pinned engine ONLY after license check; otherwise full = engine fetch manifest + verified offline cache layout
- No Rust core compilation (provisional TS core ships as bun-compiled worker)

## slices

- global_gate: none

### S1 — Standalone resolution: worker/bindings locate packaged core without repo root
- **Status**: done
- **Files**: `core/worker/worker.ts`, `core/paths.ts`, `core/paths.spec.ts`
- **Gate**: none
- **Decisions**: YAMPDF_HOME/env or module-relative discovery; compiled binary uses process.execPath dir; engine never bundled by default, explicit provisioning, no downloads on import. Delivered binding client updates bindings/ts/src/client.ts, bindings/python/src/yampdf/client.py, bindings/php/src/Client.php belong to this slice (omitted from Files: installed delendai 0.4.4 parser strips repo-relative src/ paths — upstream bug, workaround documented in S5).
- acceptance:
  - "`bun test core/paths.spec.ts` exits 0: packaged-layout resolution (worker next to core/, engine via YAMPDF_ENGINE or explicit path, never PATH search) and repo-layout fallback both verified; `bun test core/ bindings/ts` exits 0 overall"
- shipped-in: `120f770dad09`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 120f770dad09, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g4: paths 4/4 after making the home assertion layout-based (existsSync core/paths.ts) instead of machine-name-specific — review… — reviewer strengthened one brittle assertion (home name -> layout check); binding clients prefer compiled yampdf-worker when present

### S2 — Package builder: slim/full TAR + checksums + license inventory + install smoke
- **Status**: done
- **Files**: `new:tools/scripts/package/build-package.script.ts`, `new:tools/scripts/package/smoke-install.script.ts`, `new:docs/packaging.md`, `CHANGELOG.md`
- **Gate**: none
- **Decisions**: bun build --compile for a self-contained worker binary (no bun runtime needed at install); slim excludes engine; full variant deferred until Chrome-for-Testing redistribution license review (documented in docs/packaging.md); tar via host tar; checksums sha256sum
- acceptance:
  - "`bun tools/scripts/package/build-package.script.ts` exits 0 producing dist/yampdf-linux-x64-<version>-slim.tar.gz with SHA256SUMS, LICENSE, THIRD-PARTY.md, worker+core+bindings; `bun tools/scripts/package/smoke-install.script.ts` exits 0: extract to temp dir, render real PDF via packaged worker (engine provisioned explicitly), slim without engine -> honest ENGINE_UNAVAILABLE, no repo-root dependency"
- shipped-in: `120f770dad09`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 120f770dad09, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g4: build exit 0 (40.1MB TAR, bun --compile self-contained worker), smoke 6/6 ok ALL PASS — TAR extracts outside repo, sha256su… — slim ships no engine; macOS/Windows deferred honestly (no native runners)

## acceptance

- `bun test core/paths.spec.ts` exits 0: packaged-layout resolution (worker next to core/, engine via YAMPDF_ENGINE or explicit path, never PATH search) and repo-layout fallback both verified; `bun test core/ bindings/ts` exits 0 overall
- `bun tools/scripts/package/build-package.script.ts` exits 0 producing dist/yampdf-linux-x64-<version>-slim.tar.gz with SHA256SUMS, LICENSE, THIRD-PARTY.md, worker+core+bindings; `bun tools/scripts/package/smoke-install.script.ts` exits 0: extract to temp dir, render real PDF via packaged worker (engine provisioned explicitly), slim without engine -> honest ENGINE_UNAVAILABLE, no repo-root dependency
