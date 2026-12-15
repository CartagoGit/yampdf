---
id: x-d70117e7
title: "Reap the Linux browser when its worker dies on ARM64"
kind: fix
status: done
type: proposal
track: runtime
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T17:34:16.363Z
shipped-in:
  - "c77f1c4d476b"
---

# x-d70117e7 — Reap the Linux browser when its worker dies on ARM64

## goal

Apply the Linux browser parent-death policy on native ARM64 and x64 and verify both targets through the existing native-consumer matrix.

## why

The render spawn uses an x86_64-only inline assembly prctl call, so the ARM64 Linux build silently skips the policy even though native render, startup timeout, and manual cleanup passed. The native matrix currently runs the parent-death test only on x64. Linux man-pages documents that registering PR_SET_PDEATHSIG after the parent has already exited does not deliver a signal (https://man7.org/linux/man-pages/man2/PR_SET_PDEATHSIG.2const.html).

## non-goals

- Changing Windows Job Object ownership, macOS browser lifecycle, rendering behavior, or published artifacts.

## slices

- global_gate: none

### S1 — Use portable Linux parent-death setup and qualify the ARM64 worker
- **Status**: done
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `.github/workflows/native-consumer.yml`, `docs/engine-management.md`
- **Gate**: none
- **Decisions**: Reuse the existing libc dependency on Linux and propagate launch failure when the policy cannot be armed. After registration compare the current parent PID with the known spawning worker to cover the early process-exit race. Keep the pre-exec path free of allocation or locks, and keep the Linux-only test under Linux configuration. Use the existing native-consumer runners without adding a separate build matrix. The evidence covers the directly owned browser process.
- acceptance:
  - "Run `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib a_child_dies_with_its_parent -- --test-threads=1 --nocapture` locally and collect the equivalent literal test receipt on Linux x64 and ARM64 in the existing native-consumer workflow."
  - "The original browser startup and matching-runtime checks pass and Linux spawn reports an error when the parent changed before the hook completed. Run `bun run validate` and document the verified Linux behavior."
- ledger: {"activeMs":107757,"agent":"gpt-6-luna","at":"2026-12-15T17:38:28.757Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-d70117e7-S1/portable-browser-parent-death","wallMs":107757}
- shipped-in: `c77f1c4d476b`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at c77f1c4d476b, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) local cargo release test passed 2/2 parent-death cases; retained hosted native-consumer run 49605794138 Linux x64 and ARM64 cancel logs each report the two nam… (2) original browser startup/runtime and Linux early-parent-change error are covered by retained receipts; bun run validate passed; code keeps pre-exec path alloca… — Independent gpt-5.6-luna review in G54. Exact source c77f1c4d476b reviewed against integration ab87a56c. Fresh optimized local tests passed 2/2 and validate passed; hosted Linux x64/ARM64 evidence and hashes are retained. Approval scoped to x-d70117e7 S1; macOS/Windows broader workflow is not required for this Linux criterion.

## acceptance

- Run `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib a_child_dies_with_its_parent -- --test-threads=1 --nocapture` locally and collect the equivalent literal test receipt on Linux x64 and ARM64 in the existing native-consumer workflow.
- The original browser startup and matching-runtime checks pass and Linux spawn reports an error when the parent changed before the hook completed. Run `bun run validate` and document the verified Linux behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T17:34:23.611Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-d70117e7-all-G2/work"}
