---
id: x-1eaa3712
title: "Bound native worker contract fixtures and isolate installed Sass test cache"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T04:18:49.363Z
shipped-in:
  - "76d84eebd"
  - "74455c37902e0be01819c1ff906deb56cba30a07"
---

# x-1eaa3712 — Bound native worker contract fixtures and isolate installed Sass test cache

## goal

Keep worker contract fixtures bounded and diagnostically useful when a child is silent, fails to exit, or leaves stderr open. Ensure the installed Sass package test has an isolated cache and gives the same result on clean CI and developer machines.

## why

The retired implementation contained a bounded owned-worker harness with a 4 KiB stderr prefix, deadline-driven scenario execution, child kill/wait cleanup and phase diagnostics. Current worker_contract_spec.rs instead uses direct I/O; one_repeat_worker_request reads stdout to EOF at lines 402-414, which can block indefinitely if the worker keeps the pipe open. The historical helper and its tests are absent from current source. Historical retired work x-3677d286 at refs/retired/create/gpt-5.6-luna/x-3677d286-all/bounded-worker-contract-fixture; original code blobs product/yampdf/core/tests/worker_contract_spec.rs 7b1f16cd2c2f1b273179b3ffafa55b0af48f17e5. Verified current 6b050ca0dc00655f51c49fb56a1f804ee52bca8d. Current source contains an unbounded stdout.read_to_end in one_repeat_worker_request (line 411). A read-only full worker-contract run progressed into real_worker_file_repeat_returns_one_json_receipt_and_default_repeat_returns_pdf and was interrupted after no output; this is recorded as inconclusive, not a failure. The retired blob contains the bounded harness and cleanup logic; it is not reachable from current source. Independently, full optimized core tests on c-2992f884 passed all earlier suites but styles_package_spec failed missing native bundle must be refused because integration library ignores test-only YAMPDF_SASS_CACHE_DIR and reused an existing valid offline user cache. Exact isolated XDG_CACHE_HOME run passed, followed by full 410 passed, 6 ignored, exit 0. Relevant test is Linux-only and has EnvGuard already.

## non-goals

- Do not alter the worker protocol or production worker behavior.
- Do not weaken existing contract assertions or hide child failures.
- Do not claim a production defect from a test-fixture hang alone without a bounded reproduction.

## slices

- global_gate: none

### S1 — Use the bounded owned worker fixture throughout contract tests
- **Status**: done
- **Files**: `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: type
- **Decisions**: Restore or replace the owned-fixture harness with explicit deadline, bounded stderr capture and guaranteed kill/wait on failure. Replace unbounded post-request EOF reads with a bounded completion/exit observation appropriate to the one-frame contract. Retain phase-specific diagnostics and a capped stderr prefix in assertion output.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec -- --test-threads=1` including bounded silent-child and pipe-left-open cases, capped stderr, phase diagnostics and guaranteed child reap, preserving every existing contract assertion."
  - "Run `bun run validate`, verify the fixture completes without unbounded EOF reads and changes only the declared test file."
- ledger: {"activeMs":256683,"agent":"gpt-6.2-sol","at":"2026-12-20T04:56:09.683Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1eaa3712-S1/bound-native-worker-contract-fixtures-and","wallMs":256683}
- shipped-in: `74455c37902e`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 74455c37902e, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 2/2: (1) Independent optimized offline run passed 20 tests, 1 declared opt-in native stress ignored, 0 failures. Covered silent child, inherited stderr, pipe closure, p… (2) Independent bun run validate exited 0 (validate: PASS). Exact source diff 74455c379^..74455c379 changes only product/yampdf/core/tests/worker_contract_spec.rs.… — Independent exact review of x-1eaa3712 S1 source 74455c37902e0be01819c1ff906deb56cba30a07 and canonical product 604ff2040551c51e3d02487327d580b51381497d. Optimized worker-contract suite passed 20/20 with 1 declared opt-in stress skip; validate passed. Diff is test-only and bounds all fixture I/O/process cleanup. Hosted PR 50583344252 at exact head was cancelled before jobs materialized, and later metadata run 50583457480 was also cancelled; no hosted Windows success is asserted by this verdict.

### S2 — Isolate the Sass package cache in its integration fixture
- **Status**: done
- **Files**: `product/yampdf/core/tests/styles_package_spec.rs`
- **Gate**: type
- **Decisions**: Set a private absolute XDG_CACHE_HOME inside the existing EnvGuard-managed package test before exercising missing installed bundle and offline policy. Keep existing product behavior for verified cached Sass and every existing assertion. Use temporary directories and restore the original environment.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test styles_package_spec -- --test-threads=1` from a machine that has a previously populated user Sass cache as well as an empty cache; existing tampered/missing bundle assertions must both pass."
  - "Run `bun run validate` and verify the actual fixture only changes its isolated test environment."
- ledger: {"activeMs":453288,"agent":"gpt-6.2-sol","at":"2026-12-20T04:45:28.288Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1eaa3712-S2/bound-native-worker-contract-fixtures-and","wallMs":453288}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 76d84eebd, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Independent warm-cache run passed 1/1; independent run with fresh external XDG_CACHE_HOME=/tmp/x1e-xdg-empty.GqGLaX passed 1/1. Exact source adds only an EnvGu… (2) Independent bun run validate exited 0 (validate: PASS). `git diff 76d84eebd^ 76d84eebd` is exactly 3 added lines in styles_package_spec.rs: one comment and one… — Independent exact review of x-1eaa3712 S2 source 76d84eebd and canonical delivery product 909a45a03 / metadata f16ef3fa9. Warm and empty external-XDG styles package tests both passed; validate passed. Diff is strictly EnvGuard cache isolation in the fixture, with no runtime/product behavior change.
- shipped-in: `909a45a03068`

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec -- --test-threads=1` including bounded silent-child and pipe-left-open cases, capped stderr, phase diagnostics and guaranteed child reap, preserving every existing contract assertion.
- Run `bun run validate`, verify the fixture completes without unbounded EOF reads and changes only the declared test file.
- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test styles_package_spec -- --test-threads=1` from a machine that has a previously populated user Sass cache as well as an empty cache; existing tampered/missing bundle assertions must both pass.
- Run `bun run validate` and verify the actual fixture only changes its isolated test environment.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T04:18:52.816Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1eaa3712-all/work"}
