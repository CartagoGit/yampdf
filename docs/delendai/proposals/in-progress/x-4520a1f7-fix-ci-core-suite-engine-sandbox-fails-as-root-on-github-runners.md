---
id: x-4520a1f7
title: "Fix CI core-suite: engine sandbox fails as root on GitHub runners"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T08:05:22.277Z
last-transition-id: fce2a8b9-b5c9-43b4-a398-edb958980615
last-correlation-id: fce2a8b9-b5c9-43b4-a398-edb958980615
last-transition-from: ready
last-transition-at: 2026-12-03T08:05:45.606Z
---

# x-4520a1f7 — Fix CI core-suite: engine sandbox fails as root on GitHub runners

## goal

RenderSession only passed --no-sandbox inside /.dockerenv containers; GitHub Actions runners execute as root without that marker, so chrome-headless-shell exited immediately (ENGINE_UNAVAILABLE: exit null) and every render test failed. Detect root (getuid()===0) and explicit YAMPDF_NO_SANDBOX=1 opt-in alongside the container check; the CI job/container remains the isolation boundary, never a normal host user session.

## why

PR #4 (v0.3.0) core-suite CI failed 1m22s: all render-dependent tests ENGINE_UNAVAILABLE exit null on ubuntu-latest. Local WSL suite passes (non-root, no container marker needed). This is the documented sandbox exception extended to root CI runners.

## non-goals

- No --no-sandbox on normal host user sessions
- No change to the pinned engine or trust model

## slices

- global_gate: none

### S1 — Root/CI sandbox detection in RenderSession
- **Status**: pending
- **Files**: `tools/scripts/spike/render-session.script.ts`
- **Gate**: none
- **Decisions**: noSandbox = /.dockerenv || getuid()===0 || YAMPDF_NO_SANDBOX=1; documented exception, CI job is the isolation boundary
- acceptance:
  - "`bun test core/ bindings/ts` exits 0 locally (no regression); CI core-suite renders real PDFs on ubuntu-latest (root) — verified on the release PR after this lands"

## acceptance

- `bun test core/ bindings/ts` exits 0 locally (no regression); CI core-suite renders real PDFs on ubuntu-latest (root) — verified on the release PR after this lands
