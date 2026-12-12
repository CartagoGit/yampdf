---
id: x-961d663e
title: "Compare canonical saved PDF paths in the native platform proof"
kind: fix
status: review
type: proposal
track: distribution
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:44:58.939Z
---

# x-961d663e — Compare canonical saved PDF paths in the native platform proof

## goal

Prove the offline worker saves to the expected physical file when the test temp directory is accessed through an operating system alias.

## why

Hosted run 48860263295 tied to 7de5674d compiled and ran the real macOS ARM64 worker, but the test asserted a raw path spelling. The save contract returned /private/var and the fixture expected its /var alias. Linux ARM64 already passed the same gate. Windows also uses canonical native path spellings; one portable test must verify target identity rather than a specific absolute-path prefix.

## non-goals

- Keep save, caller paths, sandbox policy, PDF content and typed overwrite safety unchanged.
- Do not relax the native matrix or claim install/render support from one offline operation path test.

## slices

- global_gate: none

### S1 — Assert saved file identity with the platform canonical path
- **Status**: pending
- **Files**: `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Keep the exact native worker test and compare the reported path with the canonical expected file after save. Preserve byte equality, prior output state and overwrite refusal. Prove the alias scenario locally with a private symlink temp directory and rerun the three hosted jobs on the corrected candidate before recording platform proof.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source."
  - "`bun run validate` passes on the exact delivery branch."
- ledger: {"activeMs":37431,"agent":"gpt-6.2-sol","at":"2026-12-11T19:59:39.431Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-961d663e-S1/verify-canonical-native-save-test-path","wallMs":37431}
- shipped-in: `be593f5dd70d`

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source.
- `bun run validate` passes on the exact delivery branch.
