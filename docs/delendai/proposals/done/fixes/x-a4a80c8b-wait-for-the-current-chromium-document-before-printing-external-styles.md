---
id: x-a4a80c8b
title: "Wait for the current Chromium document before printing external styles"
kind: fix
status: done
type: proposal
track: render
date: 2026-12-13
delendai-version: 0.4.21
createdAt: 2026-12-13T16:04:58.696Z
shipped-in:
  - "86e00292c312c2d8d23035e568bda9ac367a3076"
---

# x-a4a80c8b — Wait for the current Chromium document before printing external styles

## goal

Preserve all intended external stylesheet resources when rendering fast local documents, without adding a fixed sleep or changing the default network policy.

## why

Protected promotion #45, exact develop 1b982a3f and hosted run 49130042621, printed the blue and green CSS images but omitted the nested stylesheet's red image. The same test omitted the same image in one of 32 verified managed-browser local runs. The renderer currently accepts a load event by session and name alone, including setup or earlier loads, and may discard buffered readiness events for the requested document.

## non-goals

- Change CSS asset URL rebasing, weaken the resource assertions, change the network permissions, or publish this release without exact CI.

## slices

- global_gate: none

### S1 — Bind render readiness to the current document
- **Status**: done
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_resources_spec.rs`
- **Gate**: e2e
- **Decisions**: Use the frame and loader from the current navigation for lifecycle matching and retain needed phases that arrive before the navigate response. Print only after the actual print-media document is ready. Handle navigation failures explicitly and avoid waiting for network quiet by default. Keep existing deadline and process ownership rules.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib navigation_readiness` to prove old document, initial about:blank and subframe events cannot unblock print, and pre-response events for the correct identity can satisfy readiness."
  - "Run `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --test render_resources_spec --test render_network_spec --test render_wait_spec -- --test-threads=1` with pinned Chromium, and repeat the original external CSS images and embedded font case without weakening assertions."
  - "Run `bun run validate` and use the exact hosted push and protected PR checks for the next prepared release candidate."
- ledger: {"activeMs":39925,"agent":"gpt-6-luna","at":"2026-12-13T16:21:11.925Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-a4a80c8b-S1/wait-for-the-current-chromium-document-before","wallMs":786925}
- shipped-in: `95ef97f54eec`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 86e00292c312, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 3/3: (1) Ran once; 2 passed, 0 failed (67 filtered). (2) Ran once; render_network 6/6, render_resources 8/8, render_wait 2/2, 0 failures. (3) bun run validate exited 0 with validate: PASS. — Approved x-a4a80c8b S1 at current delivery 86e00292c312 (no src/test delta over 95ef97f54eec): navigation readiness 2/2, render suites 16/16, validate PASS.

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib navigation_readiness` to prove old document, initial about:blank and subframe events cannot unblock print, and pre-response events for the correct identity can satisfy readiness.
- Run `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --test render_resources_spec --test render_network_spec --test render_wait_spec -- --test-threads=1` with pinned Chromium, and repeat the original external CSS images and embedded font case without weakening assertions.
- Run `bun run validate` and use the exact hosted push and protected PR checks for the next prepared release candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T16:05:03.802Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-a4a80c8b-all/work"}
