---
id: f-21e5c824
title: "S7: engine manager — pinned/offline policies, verified provisioning, locks, atomic activation, negative tests"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T07:14:14.132Z
last-transition-id: cfeb5009-14a7-42e7-b92d-76d956917668
last-correlation-id: cfeb5009-14a7-42e7-b92d-76d956917668
last-transition-from: in-progress
last-transition-at: 2026-12-03T07:22:47.850Z
shipped-in:
  - "b21e77c4dfae"
---

# f-21e5c824 — S7: engine manager — pinned/offline policies, verified provisioning, locks, atomic activation, negative tests

## goal

Roadmap S7 first phase (verified fixed version per security doc): a core/engine manager module with explicit enginePolicy (pinned default, offline), SHA-256-verified download to temporary, size limit, inter-process lock, atomic activation, version lockfile, traversal-safe extraction, and honest failures (corrupt download, wrong checksum, offline, concurrent). The auto/latest-compatible updater with signed metadata is a later phase (documented deferral); no fake 'latest' offline.

## why

Roadmap S7: 'Secure runtime updater, cache, pinned/offline/auto policies, negative tests — corrupt download, invalid signature, locks, revocation, interruption and activation verified'. Security doc phases: first a verified fixed version; TUF/signed-manifest updater later. S0-S6 already verify SHA-256 in the fetch tool; S7 makes it a library surface the planner/bindings use, with locks and atomic activation.

## non-goals

- No auto/latest-compatible network policy yet (phase 2, signed metadata + TUF — deferred, documented)
- No signature verification yet (phase 2; SHA-256 pin is the phase-1 trust anchor, honest about it)
- No resident update process
- No engine redistribution (license review pending)

## slices

- global_gate: none

### S1 — core/engine manager: policies, verified provisioning, lock, atomic activation
- **Status**: done
- **Files**: `new:core/engine/manager.ts`, `new:core/engine/manager.spec.ts`, `core/contract/errors.ts`
- **Gate**: none
- **Decisions**: phase 1 = verified fixed version (security doc); enginePolicy pinned|offline in contract v0 already; manager uses fetch with size cap, sha256 streaming, unzip to temp with path validation, rename activation, .lock file with O_EXCL + stale detection; previous valid version kept for recovery; revocation list honored (never activate a revoked pin)
- acceptance:
  - "`bun test core/engine` exits 0: pinned policy provisions/verifies the engine (SHA-256), offline policy never queries network and fails ENGINE_UNAVAILABLE when absent, corrupt download rejected (checksum mismatch -> no activation), concurrent provisioning serialized by lock, interrupted download leaves no active engine, activation atomic (temp dir + rename), version lockfile recorded; traversal-safe extraction"
- shipped-in: `b21e77c4dfae`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at b21e77c4dfae, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g7: exit 0, 8/8 pass 14 expects (10.3s) including REAL downloads in isolated YAMPDF_HOME dirs — tampered digest -> ENGINE_VERSI… — phase-1 trust model honest: SHA-256 pin, no signature claim; phase-2 TUF deferred in docs/engine-management.md

### S2 — Planner + bindings use the manager; fetch tool delegates; docs
- **Status**: done
- **Files**: `core/planner/planner.ts`, `tools/scripts/engine/fetch-engine.script.ts`, `new:docs/engine-management.md`, `core/README.md`
- **Gate**: none
- **Decisions**: planner calls ensureEngine(policy) before session start; offline policy with provisioned engine works without network; fetch tool becomes a thin CLI over the manager (same pin/SHA)
- acceptance:
  - "`bun test core/ bindings/ts` exits 0 with planner resolving engine through the manager (pinned default); `bun tools/scripts/engine/fetch-engine.script.ts` exits 0 delegating to the manager; docs state phase-1 trust model and phase-2 deferral honestly"
- shipped-in: `b21e77c4dfae`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at b21e77c4dfae, validate exit 0 and tests 97/97 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g7: fetch tool exit 0 'engine ready: Google Chrome for Testing 158.0.8127.107'; implementer suite 97/97 on develop b21e77c; rev… — follow-up needed: make paths.spec home assertion layout-based (existsSync core/paths.ts) — reviewer identified in S6 but product changes cannot ride verdict units; will propose as separate fix

## acceptance

- `bun test core/engine` exits 0: pinned policy provisions/verifies the engine (SHA-256), offline policy never queries network and fails ENGINE_UNAVAILABLE when absent, corrupt download rejected (checksum mismatch -> no activation), concurrent provisioning serialized by lock, interrupted download leaves no active engine, activation atomic (temp dir + rename), version lockfile recorded; traversal-safe extraction
- `bun test core/ bindings/ts` exits 0 with planner resolving engine through the manager (pinned default); `bun tools/scripts/engine/fetch-engine.script.ts` exits 0 delegating to the manager; docs state phase-1 trust model and phase-2 deferral honestly
