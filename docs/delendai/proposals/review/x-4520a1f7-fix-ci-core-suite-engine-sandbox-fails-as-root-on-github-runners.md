---
id: x-4520a1f7
title: "Fix CI core-suite: engine sandbox fails as root on GitHub runners"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T08:05:22.277Z
last-transition-id: f9ace25d-8154-434f-be0d-30e717e45254
last-correlation-id: f9ace25d-8154-434f-be0d-30e717e45254
last-transition-from: in-progress
last-transition-at: 2026-12-03T08:30:25.714Z
shipped-in:
  - "c2fe68fcb611"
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
- **Status**: done
- **Files**: `tools/scripts/spike/render-session.script.ts`
- **Gate**: none
- **Decisions**: noSandbox = /.dockerenv || getuid()===0 || YAMPDF_NO_SANDBOX=1; documented exception, CI job is the isolation boundary
- acceptance:
  - "`bun test core/ bindings/ts` exits 0 locally (no regression); CI core-suite renders real PDFs on ubuntu-latest (root) — verified on the release PR after this lands"
- shipped-in: `c2fe68fcb611`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at c2fe68fcb611, validate exit 0 and tests 114/114 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree: local suite 114/114 0 fail; CI run 47065955169 conclusion=success (core-suite pass 2m31s, gate pass, ci aggregator pass, GitGu… — sandbox exception documented in code comment; no --no-sandbox on normal host sessions

## acceptance

- `bun test core/ bindings/ts` exits 0 locally (no regression); CI core-suite renders real PDFs on ubuntu-latest (root) — verified on the release PR after this lands
