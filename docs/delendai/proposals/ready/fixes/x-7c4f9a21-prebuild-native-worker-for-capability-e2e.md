---
id: x-7c4f9a21
title: "Prebuild the native worker for clean capability E2E entry"
kind: fix
status: ready
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T00:00:00.000Z
---

# x-7c4f9a21 — Prebuild the native worker for clean capability E2E entry

## goal

Make the capability browser fixture own native-worker preparation before the Preview server hook timeout begins.

## evidence

In a fresh review worktree the worker was absent. `createPreviewServer` synchronously invoked the cold `cargo build --release --bin yampdf-worker` during `beforeAll`; the hook timed out after about 5 seconds before browser assertions. The explicit build took 1m26s. With the worker present, the exact capability test passed 6/6 with 81 assertions at 1440x900, 1280x640 and 390x844.

## scope

Fixture/runner preparation only. Preserve the existing browser ownership and geometry assertions; do not increase arbitrary assertion timeouts or change Preview production behavior. The clean-entry path must prepare or bind the canonical native worker before `createPreviewServer`, and warm-entry behavior must remain green.

## acceptance

- `bun test apps/preview/tests/capabilities.spec.ts --bail` passes from a clean entry with the worker absent, and passes again with the worker already present.
- The run records the worker preparation phase separately from browser hook/assertion phases and leaves no owned browser process.
- `bunx tsc --noEmit` and `bun run validate` pass.

