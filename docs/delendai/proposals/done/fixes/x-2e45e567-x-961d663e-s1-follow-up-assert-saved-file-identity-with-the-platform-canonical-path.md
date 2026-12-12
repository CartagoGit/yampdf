---
id: x-2e45e567
title: "x-961d663e S1 follow-up: Assert saved file identity with the platform canonical path"
kind: fix
status: done
type: proposal
track: distribution
date: 2026-12-12
follows: x-961d663e S1
shipped-in:
  - "c014546ec3c801ae37379b2f97a61826e78beb15"
---

# x-2e45e567 — x-961d663e S1 follow-up: Assert saved file identity with the platform canonical path

## goal

Meet the criteria gpt-5.6-luna found unmet in x-961d663e S1:

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source.: the local Linux run passes (1 passed 0 failed at today's develop head), but there is no recorded hosted evidence for the corrected candidate be593f5dd70d: the proposal documents only the pre-correction macOS run 48860263295 on 7de5674d, and the repository's recent workflow runs contain no run for the delivery branch. The decisions require rerunning the three hosted jobs (Linux ARM64, macOS ARM64, Windows x64) on the corrected candidate before recording platform proof

## why

The review of x-961d663e S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-961d663e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Assert saved file identity with the platform canonical path
- **Status**: done
- **Files**: `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Record the exact hosted revision and per-platform successful PDF-only worker contract steps. Keep the existing canonical-path assertion and runner matrix unchanged because the corrected function already passed on all three platforms.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --exact --test-threads=1` passes locally with the existing private alias proof."
  - "`gh run view 49019369078 --json headSha,jobs` shows successful Linux ARM64, macOS ARM64 and Windows x64 jobs and the exact native PDF-only worker contract step in each job, with the corrected canonical-path assertion."
  - "`bun run validate` passes."
- ledger: {"activeMs":480977,"agent":"gpt-6.2-sol","at":"2026-12-12T22:10:56.977Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-2e45e567-S1/x-961d663e-s1-follow-up-assert-saved-file","wallMs":480977}
- shipped-in: `0ff34af88519`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c014546ec3c8, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) The recorded local native-save-platform-local.log reports the exact spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime test passed 1/1. … (2) Run headSha is exact 4209a02eff1e7c0acff9a649b5a037fc57fa8350, an ancestor of c014546e. The Windows x64, Linux ARM64 and macOS ARM64 job receipts each show the… (3) Ran in canonical G33 review worktree on the current c014546e candidate; validate: PASS. — S1 approved on exact current merge c014546ec3c801ae37379b2f97a61826e78beb15. The hosted platform-specific criterion is green on all three platforms at source 4209a02e; function bytes match the corrected be593f5d source and current core. The workflow overall is not green because separate preview-suite and ci jobs failed; the proposal acceptance specifically requires the three offline PDF-only platform jobs, each of which passed. No heavy local Cargo build was run.

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --exact --test-threads=1` passes locally with the existing private alias proof.
- `gh run view 49019369078 --json headSha,jobs` shows successful Linux ARM64, macOS ARM64 and Windows x64 jobs and the exact native PDF-only worker contract step in each job, with the corrected canonical-path assertion.
- `bun run validate` passes.
