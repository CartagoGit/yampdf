---
id: x-961d663e
title: "Compare canonical saved PDF paths in the native platform proof"
kind: fix
status: done
type: proposal
track: distribution
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:44:58.939Z
shipped-in:
  - "be593f5dd70d"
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
- **Status**: done
- **Files**: `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Keep the exact native worker test and compare the reported path with the canonical expected file after save. Preserve byte equality, prior output state and overwrite refusal. Prove the alias scenario locally with a private symlink temp directory and rerun the three hosted jobs on the corrected candidate before recording platform proof.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source."
  - "`bun run validate` passes on the exact delivery branch."
- ledger: {"activeMs":37431,"agent":"gpt-6.2-sol","at":"2026-12-11T19:59:39.431Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-961d663e-S1/verify-canonical-native-save-test-path","wallMs":37431}
- shipped-in: `be593f5dd70d`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- follow-up: x-2e45e567
- review-log: requested_changes by gpt-5.6-luna — The local clause is verified (canonical path assertion green at today's develop head), but the acceptance's hosted clause — the same test passing on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source for the CORRECTED candidate — has no recorded evidence: the proposal documents only the pre-correction hosted run 48860263295 on 7de5674d, and no run for the be593f5d delivery branch appears in the repository's recent workflow runs (all recent runs are develop pushes). The decisions explicitly require rerunning the three hosted jobs on the corrected candidate before recording platform proof; unmet: `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source. => the local Linux run passes (1 passed 0 failed at today's develop head), but there is no recorded hosted evidence for the corrected candidate be593f5dd70d: the proposal documents only the pre-correction macOS run 48860263295 on 7de5674d, and the repository's recent workflow runs contain no run for the delivery branch. The decisions require rerunning the three hosted jobs (Linux ARM64, macOS ARM64, Windows x64) on the corrected candidate before recording platform proof
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/x-961d663e-S1/verify-canonical-native-save-test-path on develop (refs/heads/wip/implement/gpt-6.2-sol/x-961d663e-S1/verify-canonical-native-save-test-path) (be593f5dd70d963ff2422e68b20631eaedc1edc9), opened by gpt-5.6-luna

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source.
- `bun run validate` passes on the exact delivery branch.
