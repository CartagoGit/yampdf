---
id: x-b0bfe18c
title: "Reproduce Windows release worker archives across clean builds"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T05:51:51.261Z
shipped-in:
  - "823a36474dfa9afbd81af0f7e21532c3a037484e"
---

# x-b0bfe18c — Reproduce Windows release worker archives across clean builds

## goal

Eliminate Windows linker metadata drift so the release worker hashes agree across repeated clean builds of the same source with the same toolchain.

## why

The second attempt of run 49721751386 stopped before npm publication. The two Windows PE executables each differed by 24 bytes in the COFF timestamp, three debug-directory timestamps and the CodeView GUID. Linux and macOS binaries matched, and the published Windows assets were correctly kept intact.

## non-goals

- Overwrite historical assets or weaken checksums and immutability gates.
- Certify repeatability across different toolchains or runner images.

## slices

- global_gate: none

### S1 — Make Windows worker linker metadata reproducible
- **Status**: done
- **Files**: `.github/workflows/worker-artifacts.yml`
- **Gate**: type
- **Decisions**: Forward /Brepro only to the final MSVC worker link with cargo rustc. Prove byte equality with fresh Windows jobs for the same SHA, linker, SDK and runner image. Keep rehearsal uploads separate from releases and keep all existing integrity checks.
- acceptance:
  - "Run the exact `cargo rustc --locked --offline --release --target <windows-triple> --bin yampdf-worker --manifest-path product/yampdf/core/Cargo.toml -- -C link-arg=/Brepro` route for both Windows targets. Confirm that non-Windows targets keep the existing command."
  - "Inspect two completed non-publishing worker artifact rehearsals using `gh run view` and retain the same exact candidate SHA, compiler, Windows SDK, linker and runner image versions. Download their Windows x64 and arm64 proof artifacts and compare the raw binaries using `cmp` and SHA-256 by architecture."
  - "Run each generated worker with `node tools/scripts/package/worker-artifacts.script.ts prove` in the workflow and run the existing `bun run validate` gate. The release asset workflow must still reject mismatched hashes."
- ledger: {"activeMs":484946,"agent":"gpt-6.2-sol","at":"2026-12-16T07:01:42.946Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b0bfe18c-S1/reproduce-windows-release-worker-archives-across","wallMs":3925946}
- shipped-in: `c7d861ce3752`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 823a36474dfa, validate exit 0 and tests 84/84 claimed, no recorded run cited; acceptance 3/3: (1) workflow lines 160,165-170; exact /Brepro route and unchanged non-Windows cargo build. (2) Runs 49740187143 and 49740198662 success on develop at 823a364; fresh artifact download, sha256sum and cmp pass for x64/arm64; rustc 1.99.0, MSVC 14.52.37025, … (3) Both rehearsal proof receipts pass; bun run validate exits 0; targeted CI tests 84/84; only intended workflow/proposal files changed. — Independent Luna review: exact delivery verified with fresh GitHub artifact downloads and raw cmp.

## acceptance

- Run the exact `cargo rustc --locked --offline --release --target <windows-triple> --bin yampdf-worker --manifest-path product/yampdf/core/Cargo.toml -- -C link-arg=/Brepro` route for both Windows targets. Confirm that non-Windows targets keep the existing command.
- Inspect two completed non-publishing worker artifact rehearsals using `gh run view` and retain the same exact candidate SHA, compiler, Windows SDK, linker and runner image versions. Download their Windows x64 and arm64 proof artifacts and compare the raw binaries using `cmp` and SHA-256 by architecture.
- Run each generated worker with `node tools/scripts/package/worker-artifacts.script.ts prove` in the workflow and run the existing `bun run validate` gate. The release asset workflow must still reject mismatched hashes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T05:51:58.006Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b0bfe18c-all/work"}
