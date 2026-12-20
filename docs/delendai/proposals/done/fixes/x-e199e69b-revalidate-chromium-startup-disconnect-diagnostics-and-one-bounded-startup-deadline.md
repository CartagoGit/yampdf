---
id: x-e199e69b
title: "Revalidate Chromium startup disconnect diagnostics and one bounded startup deadline"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T04:17:52.123Z
shipped-in:
  - "4cebf804a1ebb7333ab02bab19adad5cea598b46"
---

# x-e199e69b — Revalidate Chromium startup disconnect diagnostics and one bounded startup deadline

## goal

Distinguish an engine that exits before announcing DevTools from a real startup deadline timeout, while keeping the existing public error contract and bounding the complete startup interval.

## why

Current RenderSession::start uses a channel of String and maps stderr EOF or reader failure to the same recv_timeout path as silence (render_service.rs:468-491). The historical proposal explicitly required ENGINE_UNAVAILABLE for immediate exit with bounded sanitized detail and RENDER_TIMEOUT for a silent process. TCP connect and handshake currently each receive the full timeout rather than one remaining monotonic budget. Historical retired work x-2d70bd0f at refs/retired/create/gpt-5.6-luna/x-2d70bd0f-all/chromium-startup-diagnostics; original code blobs product/yampdf/core/src/render/render_service.rs f1f73ab06e4dd3612db6be71251de324c097597a, product/yampdf/core/tests/engine_startup_spec.rs c86eccca0163d586a5c02bd6bda2f43dadf522e4. Verified current 6b050ca0dc00655f51c49fb56a1f804ee52bca8d. 2 passed, 0 failed; current suite covers cleanup and silent timeout but not immediate-exit classification. The missing distinction is observable by inspection of the current reader channel and recv_timeout mapping; no new failing fixture was claimed.

## non-goals

- Do not change error constants or invent a new public error code.
- Do not expose raw Chromium stderr, user documents or secrets.
- Do not change normal successful startup or renderer publication behavior.

## slices

- global_gate: none

### S1 — Bound startup phases and classify confirmed engine exit
- **Status**: done
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/engine_startup_spec.rs`
- **Gate**: type
- **Decisions**: Carry a bounded sanitized reader result (success, EOF/exit, or read error) through the startup channel. Use ENGINE_UNAVAILABLE only for confirmed pre-DevTools process exit/read failure and preserve RENDER_TIMEOUT for a silent process. Compute one Instant deadline and pass only remaining time to URL wait, TCP connect and handshake.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` proving immediate fixture exit returns ENGINE_UNAVAILABLE with bounded sanitized detail, silent process remains RENDER_TIMEOUT, normal synthetic startup works, and one monotonic startup deadline bounds all phases."
  - "Run `bun run validate` and verify successful render behavior with the pinned worker and engine."
- ledger: {"activeMs":30620,"agent":"gpt-6.2-sol","at":"2026-12-20T04:42:59.620Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e199e69b-S1/revalidate-chromium-startup-disconnect","wallMs":1044620}
- shipped-in: `4cebf804a1eb`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 4cebf804a1eb, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Exact command passed 5/5 startup tests: immediate exit unavailable, silent timeout, valid synthetic startup, delayed handshake single deadline, nonblocking soc… (2) bun run validate PASS; hosted native-consumer run 50582240750 at exact b1821fe2b passed all Linux x64/arm64, macOS x64/arm64 and Windows x64 jobs, including pi…

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` proving immediate fixture exit returns ENGINE_UNAVAILABLE with bounded sanitized detail, silent process remains RENDER_TIMEOUT, normal synthetic startup works, and one monotonic startup deadline bounds all phases.
- Run `bun run validate` and verify successful render behavior with the pinned worker and engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T04:17:57.434Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e199e69b-all/work"}
