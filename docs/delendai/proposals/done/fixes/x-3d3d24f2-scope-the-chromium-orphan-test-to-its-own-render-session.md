---
id: x-3d3d24f2
title: "Scope the Chromium orphan test to its own render session"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.23
createdAt: 2026-12-14T00:56:11.920Z
shipped-in:
  - "9209db6f9765"
---

# x-3d3d24f2 — Scope the Chromium orphan test to its own render session

## goal

Make the Linux orphan test observe the exact live Chromium child of its render thread instead of racing unrelated processes in procfs.

## why

GitHub Actions run 49183251342 failed in engine_orphan_spec after a successful global scan, when a separately enumerated /proc/<pid>/exe disappeared. The test should remain strict about the executable identity and render timeout while tracking the process it actually owns.

## non-goals

- Change production process supervision, renderer security, or release certification rules.

## slices

- global_gate: none

### S1 — Verify the owned Chromium child while a real render is running
- **Status**: done
- **Files**: `product/yampdf/core/tests/engine_orphan_spec.rs`
- **Gate**: type
- **Decisions**: Use the Linux render thread's own child set as the process identity, assert the real executable remains readable during the in-flight render, and retain the original RENDER_TIMEOUT assertion using the pinned browser.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_orphan_spec -- --test-threads=1` passes with the checksum-verified pinned Chromium on Linux."
  - "`bun run validate` passes."
- ledger: {"activeMs":317558,"agent":"gpt-6-luna","at":"2026-12-14T01:03:57.558Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-3d3d24f2-S1/owned-chromium","wallMs":317558}
- shipped-in: `9209db6f9765`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 9209db6f9765, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_orphan_spec -- --test-threads=1 passed 1/1 (2) bun run validate exited 0 with validate: PASS — Independent security review of shipped-in 9209db6f9765; the real pinned Chromium render test found the executable during the in-flight render. No changes requested.

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_orphan_spec -- --test-threads=1` passes with the checksum-verified pinned Chromium on Linux.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T00:56:14.624Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-3d3d24f2-all-G2/work"}
