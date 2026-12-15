---
id: x-f42262a6
title: "Keep the Linux x64 musl worker executable after static linking"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T20:43:36.126Z
shipped-in:
  - "e53e0c1a86c2"
---

# x-f42262a6 — Keep the Linux x64 musl worker executable after static linking

## goal

Build an executable statically linked Linux x64 musl release worker that runs the one-page PDF inspection under the existing native proof.

## why

Hosted rehearsal 49160853245 at develop 5107eb03 built the x64-musl worker with musl-gcc forced as the Rust linker, but the worker exited with SIGSEGV in job 151229218799 before returning any result. The Linux arm64 musl worker and both glibc variants passed. Compare default and explicitly forced linkers in the existing toolbox and preserve the hosted runtime proof.

## non-goals

- Do not weaken the native inspection, static ABI, identity, or checksum checks.
- Do not publish release assets or registry packages.

## slices

- global_gate: none

### S1 — Use working Rust linkage for the x64 musl worker
- **Status**: done
- **Files**: `.github/workflows/worker-artifacts.yml`
- **Gate**: type
- **Decisions**: Keep architecture-specific C compilation with musl headers. Change the x64 Rust linker setting only after empirically verifying the release executable and leave the working arm64 path intact. Rehearse all eight targets on the new exact commit.
- acceptance:
  - "`node tools/scripts/package/worker-artifacts.script.ts prove linux-x64-musl BINARY OUTPUT` runs a real PDF inspection and verifies static linkage."
  - "The hosted rehearsal succeeds for the linux-x64-musl target, and `bun run validate` passes."
- ledger: {"activeMs":35252,"agent":"gpt-6-luna","at":"2026-12-13T20:45:55.252Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-f42262a6-S1/fix-x64-musl-static-linker","wallMs":35252}
- shipped-in: `e53e0c1a86c2`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at e53e0c1a86c2, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 2/2: (1) Ran it once in the review worktree against the linux-x64-musl worker binary downloaded from the hosted run artifacts (run 49162028892, artifact worker-linux-x6… (2) Verified the hosted rehearsal with gh: workflow worker-artifacts run 49162028892 at headSha 8782bcee7fa0fcb60a0cf184a3fb3a57e22872bd (the land merge on develop… — no test suite is named by this type-gate slice; tests counts are the 40 validate checks. Delivery: one-line workflow change keeping the Rust default linker for x64 musl (CC_x86_64_unknown_linux_musl=musl-gcc retained), arm64 path untouched
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/x-f42262a6-S1/fix-x64-musl-static-linker on develop (refs/heads/wip/implement/gpt-6-luna/x-f42262a6-S1/fix-x64-musl-static-linker) (e53e0c1a86c22c1faabcdb55e25de9198465b575), opened by mai-code-2-flash

## acceptance

- `node tools/scripts/package/worker-artifacts.script.ts prove linux-x64-musl BINARY OUTPUT` runs a real PDF inspection and verifies static linkage.
- The hosted rehearsal succeeds for the linux-x64-musl target, and `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T20:43:46.409Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-f42262a6-all/work"}
