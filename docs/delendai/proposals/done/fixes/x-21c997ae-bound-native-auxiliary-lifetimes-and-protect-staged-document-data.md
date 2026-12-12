---
id: x-21c997ae
title: "Bound native auxiliary lifetimes and protect staged document data"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:12:39.491Z
shipped-in:
  - "bf44e77a53b9"
  - "b1b42cba4f43"
---

# x-21c997ae — Bound native auxiliary lifetimes and protect staged document data

## goal

Keep Sass and render staging private, preserve valid imports and bound compiler cleanup and managed-engine lock ownership.

## why

December 12 N03–N06 still match develop. The current Sass reader can join a descendant's pipe after its parent exits; staging drops ordinary inline or nested relative Sass imports; temporary document files can inherit permissive user masks; and the engine's stale-owner check is incomplete outside Linux. Keep f-e70bcb91 Windows renderer ownership as a distinct change.

## non-goals

- Use only existing authorized input roots and a private staging workspace.
- Keep engine download digest, activation policy and package behavior.

## slices

- global_gate: none

### S1 — Own Sass staging and compiler pipes through completion
- **Status**: done
- **Files**: `product/yampdf/core/src/io/process_guard.rs`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/tests/process_guard_spec.rs`, `product/yampdf/core/tests/styles_service_spec.rs`
- **Gate**: type
- **Decisions**: Reuse a capped bounded pipe-drain lifecycle and keep group ownership through exit and cancellation. Stage valid caller-relative Sass modules inside the approved base, with one private directory constructor for local transient data.
- acceptance:
  - "`cargo test --release --test process_guard_spec --test styles_service_spec --manifest-path product/yampdf/core/Cargo.toml` proves bounded compiler completion, ordinary inline and nested relative imports and owner-only staged data where the OS supports explicit modes."
  - "`cargo test --release --lib verifier_ --manifest-path product/yampdf/core/Cargo.toml` confirms shared pipe capture retains buffered verifier output, rejects incomplete drains and enforces the verifier byte limit."
- ledger: {"activeMs":63852,"agent":"gpt-6.2-sol","at":"2026-12-12T02:35:01.852Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-21c997ae-S1/sass-owned-staging-and-drain","wallMs":791852}
- shipped-in: `a61e781be377`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at bf44e77a53b9, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD, which contains the re-delivery bf44e77a53b9 (the integration merge carrying this proposal's sl… (2) Ran exactly as declared: 3 passed (62 filtered), exit 0 — the shared pipe-capture, incomplete-drain rejection and verifier byte-limit rows green — Independent reviewer (implementer gpt-6.2-sol; implementing unit primary gpt-6-luna). The re-delivery bf44e77a53b9 is the integration merge carrying this proposal's slices (this hash also joined the earlier engine-trust contamination report, where these same tests failed 4/7 BEFORE this work); my HEAD contains it and every gate run above executed against that tree. The delivery owns Sass staging and compiler pipes through completion with the capped bounded pipe-drain lifecycle, group ownership held through exit and cancellation, and valid caller-relative Sass modules staged inside the approved base via one private directory constructor. All declared gates green in this unit.

### S2 — Use the same private staging owner for renderer documents
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/src/io/process_guard.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_stage_spec.rs`, `product/yampdf/core/tests/engine_profile_spec.rs`
- **Gate**: type
- **Decisions**: Create separate private staging entries without changing ownership of caller files or input asset roots. Preserve the staged document and browser-profile cleanup paths.
- acceptance:
  - "`cargo test --release --test render_stage_spec --test engine_profile_spec --manifest-path product/yampdf/core/Cargo.toml` checks restrictive creation under a normal caller mask, exact document contents and cleanup after render failure."
- ledger: {"activeMs":526884,"agent":"gpt-6.2-sol","at":"2026-12-12T04:20:34.884Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-21c997ae-S2/private-render-stage-owner","wallMs":4902884}
- shipped-in: `f1dd5b210c8f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at bf44e77a53b9, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in this review unit at its current HEAD (contains the re-delivery bf44e77a53b9): render_stage_spec 3 passed + engine_profile_spec 10 pa… — Independent reviewer (implementer gpt-6.2-sol). The delivery gives renderer documents the same private staging owner as S1 without changing caller-file or input-asset-root ownership, preserving staged-document and browser-profile cleanup paths — proven by the green render_stage/engine_profile suites. Non-goal compliance observed in the tests (caller files untouched).

### S3 — Use bounded cross-platform ownership for managed engine activation
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `new:product/yampdf/core/src/engine/provision_lock_service.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `new:product/yampdf/core/tests/managed_engine_lock_spec.rs`, `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `docs/engine-management.md`
- **Gate**: e2e
- **Decisions**: Use a stable kernel-locked file plus a short-lived empty directory at the legacy marker path. The kernel releases ownership after process failure, and the next owner adopts its empty marker. Preserve legacy PID files without guessing their ownership, and report bounded contention. Exercise the same lock implementation in the existing native platform matrix.
- acceptance:
  - "`cargo test --locked --release --test engine_trust_spec --manifest-path product/yampdf/core/Cargo.toml` proves one concurrent repair and preserves installed-engine verification."
  - "`cargo test --locked --release --test managed_engine_lock_spec --manifest-path product/yampdf/core/Cargo.toml` proves owner contention, crash recovery, stable lock file identity, and preservation of a legacy marker."
  - "`bun tools/scripts/ci/workflows.script.ts` and the existing offline native platform matrix cover the lock suite on Linux ARM64, macOS ARM64, and Windows x64."
- ledger: {"activeMs":1103055,"agent":"gpt-6.2-sol","at":"2026-12-12T08:20:13.055Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-21c997ae-S3/portable-engine-provision-lock","wallMs":4419055}
- shipped-in: `040ac9e7f1c2`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at bf44e77a53b9, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared (serially, the suite's own CI profile) at its current HEAD, which contains the re-delivery bf44e77a53b9: 7 passed, 0 failed, exit 0 (2.… (2) Ran exactly as declared: 3 passed, 0 failed, exit 0 — owner contention, crash recovery, stable lock-file identity and legacy-marker preservation rows green (3) bun tools/scripts/ci/workflows.script.ts exit 0 (CI WORKFLOWS AUDIT PASS) — the pr.yml workflow includes the lock suite in the offline native platform matrix; … — Independent reviewer (implementer gpt-6.2-sol). The re-delivery bf44e77a53b9 is the integration merge carrying this proposal's slices; my HEAD contains it and every gate run above executed against that tree. The delivery replaces the legacy PID-marker ownership with a stable kernel-locked file plus a short-lived empty directory at the legacy marker path: the kernel releases ownership on process failure, the next owner adopts the empty marker, legacy PID files are preserved without ownership guessing, and contention is reported bounded — proven by the green lock suite (contention, crash recovery, stable identity, legacy marker) and engine_trust rows (one concurrent repair, installed-engine verification preserved), with the workflows audit wiring the suite into the native platform matrix (hosted legs green in run 48998054188).

### S4 — Keep Sass staging independent of unrelated project files
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/tests/styles_service_spec.rs`
- **Gate**: type
- **Decisions**: Constrain staging to Sass inputs that the requested compilation can use while preserving private exclusive files, cancellation and existing resource ownership. Retain the legitimate staged dependency and byte limits, caller-relative local imports including nested modules, and containment checks. Use existing Sass resolution or staging facilities so the core does not grow its own stylesheet parser.
- **Reproduction**: A local v0.17.0 native release build and its verified bundled Sass compiler compile an import-free inline stylesheet against an empty base. The same stylesheet fails with `COMPILE_FAILED` after adding 16,385 unrelated JavaScript entries in a caller-owned dependency directory.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test styles_service_spec` proves that unrelated entries above the old cap do not prevent an import-free inline stylesheet from compiling, and that actual local Sass and CSS imports, private staging and cleanup still work."
  - "`bun run validate` confirms the unchanged public style contract."
- shipped-in: `b1b42cba4f43`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at b1b42cba4f43, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit at its current HEAD (contains the re-delivery bf44e77a53b9): 8 passed, 0 failed, exit 0 (3.61s) — the unrelated-ent… (2) bun run validate PASS, exit 0 in this review unit — Independent reviewer (implementer gpt-6.2-sol). The delivery constrains Sass staging to inputs the requested compilation can use (fixing the audit repro where 16,385 unrelated caller-owned entries forced COMPILE_FAILED on an import-free inline stylesheet) while preserving private exclusive files, cancellation, byte limits, caller-relative local imports including nested modules, containment checks and the existing Sass resolution/staging facilities (no new stylesheet parser). Public style contract unchanged (validate green).

## acceptance

- `cargo test --release --test process_guard_spec --test styles_service_spec --manifest-path product/yampdf/core/Cargo.toml` proves bounded compiler completion, ordinary inline and nested relative imports and owner-only staged data where the OS supports explicit modes.
- `cargo test --release --test render_stage_spec --test engine_profile_spec --manifest-path product/yampdf/core/Cargo.toml` checks restrictive creation under a normal caller mask, exact document contents and cleanup after render failure.
- `cargo test --locked --release --test engine_trust_spec --manifest-path product/yampdf/core/Cargo.toml` proves one concurrent repair and preserves installed-engine verification.
- `cargo test --locked --release --test managed_engine_lock_spec --manifest-path product/yampdf/core/Cargo.toml` proves owner contention, crash recovery, stable lock file identity, and preservation of a legacy marker.
- `bun tools/scripts/ci/workflows.script.ts` and the existing offline native platform matrix cover the lock suite on Linux ARM64, macOS ARM64, and Windows x64.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test styles_service_spec` proves that unrelated entries above the old cap do not prevent an import-free inline stylesheet from compiling, and that actual local Sass and CSS imports, private staging and cleanup still work.
- `bun run validate` confirms the unchanged public style contract.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:12:46.492Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-21c997ae-all/work"}
