---
id: x-9f7265d1
title: "Preserve canonical Windows paths at the Dart Sass argument boundary"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T10:07:42.183Z
shipped-in:
  - "c07d2ccbd7cd"
---

# x-9f7265d1 — Preserve canonical Windows paths at the Dart Sass argument boundary

## goal

Compile external SCSS and indented Sass on Windows by converting Rust canonical Windows paths into Dart-compatible argv paths only at the compiler invocation boundary, while preserving canonicalization and filesystem trust checks.

## why

Hosted native-consumer run 49258527872 reached the Windows cold external SCSS render after provision succeeded, then failed with `FormatException: Invalid character (at character 1) ?`. The official pinned Dart Sass 1.108.2 Windows x64 runtime compiles ordinary drive-letter paths and reproduces this failure when the canonical `\\?\C:\...` input and load-path arguments are passed through to Sass.

## non-goals

- Do not weaken canonical path checks, workspace containment checks, or Sass cache ownership and activation checks.
- Do not change Sass pins, archive extraction, download behavior, SDK packaging, release metadata, or registry contents.
- Do not normalize or remove extended Windows path prefixes outside arguments passed to Dart Sass.

## slices

- global_gate: e2e

### S1 — Normalize safe canonical Windows paths for Dart Sass argv
- **Status**: done
- **Files**: `product/yampdf/core/src/styles/styles_service.rs`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib dart_argument_path` proves canonical extended drive-letter paths and extended UNC paths are converted only for Dart Sass argv; ordinary drive-letter paths, normal UNC paths, and Unix paths remain unchanged; unsupported extended-only/device namespaces fail explicitly instead of being silently rewritten."
  - "`bun run validate` passes, and the project Rust all-target gate compiles the changed core."
  - "`gh workflow run native-consumer.yml --ref develop` completes the Windows x64 consumer job successfully; its clean consumer installs the SDK, provisions the checked-in official Sass target, renders SCSS cold, renders Sass warm offline, and retains the CSS no-provisioning and offline-miss checks."
- ledger: {"activeMs":77782,"agent":"gpt-6-luna","at":"2026-12-14T10:26:53.782Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-9f7265d1-S1/windows-sass-argv","wallMs":77782}
- shipped-in: `c07d2ccbd7cd`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c07d2ccbd7cd, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g44): exit 0 with 2 passed, 0 failed, 84 filtered out — styles::styles_service::dart… (2) Both ran exactly as declared: bun run validate exit 0 with verdict "validate: PASS"; bun tools/scripts/ci/rust-all-targets.script.ts exit 0 — "Compiling yampdf… (3) Dispatched exactly as declared (gh workflow run native-consumer.yml --ref develop, with delivery c07d2ccbd7cd verified on origin/develop before dispatch): GitH… — All three acceptance items executed verbatim in the review worktree / via the declared CI dispatch at the tree containing delivery c07d2ccbd7cd (ancestor of HEAD and origin/develop). tests 2/2 = the lib test binary's countable cases; validate/rust-all-targets/CI-run are cited per criterion. Non-goals hold: normalization is argv-only for Dart Sass (other paths untouched), unsupported namespaces fail loudly, no new dependencies.

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib dart_argument_path` proves canonical extended drive-letter paths and extended UNC paths are converted only for Dart Sass argv; ordinary drive-letter paths, normal UNC paths, and Unix paths remain unchanged; unsupported extended-only/device namespaces fail explicitly instead of being silently rewritten.
- `bun run validate` passes, and the project Rust all-target gate compiles the changed core.
- `gh workflow run native-consumer.yml --ref develop` completes the Windows x64 consumer job successfully; its clean consumer installs the SDK, provisions the checked-in official Sass target, renders SCSS cold, renders Sass warm offline, and retains the CSS no-provisioning and offline-miss checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T10:07:48.483Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-9f7265d1-all-G2/windows-sass-argv"}
