---
id: x-805781dd
title: "Verify and protect the Ubuntu runner system sandbox path before rendering"
kind: fix
status: review
type: proposal
track: runtime
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T14:34:01.777Z
---

# x-805781dd — Verify and protect the Ubuntu runner system sandbox path before rendering

## goal

Run the real Ubuntu system sandbox qualification on protected vendor directories and make core validation failures identify the rejected path component.

## why

The first candidate run verified the helper file and failed on the parent path in both architectures. The pinned runner-image code makes /opt recursively writable, while the verified vendor archives declare root-owned 0755 directories.

## non-goals

- Allowing writable directories or symbolic links for the helper, changing AppArmor or kernel policies, installing a custom privileged binary, promoting or publishing a package.

## slices

- global_gate: none

### S1 — Diagnose parent rejection and tighten only trusted directories on the disposable runner
- **Status**: review
- **DependsOn**: [x-f71ccbc3]
- **Files**: `product/yampdf/core/src/engine/engine_service.rs`, `.github/workflows/ubuntu-system-sandbox-proof.yml`, `docs/engine-management.md`
- **Gate**: type
- **Decisions**: Preserve the exact runtime trust rules. Surface which fixed component failed and whether metadata or permissions caused the rejection. Verify path ancestry top-down and on the disposable CI runner remove group and other write permissions from only the root-owned vendor path, before installing the verified signed-source package. Record before and after permissions and keep AppArmor restrictions enabled.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib system_sandbox`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`."
  - "Run `gh workflow run ubuntu-system-sandbox-proof.yml --ref develop`. Verify exact artifacts, runner permission changes, AppArmor continuity, and actual sandboxed rendering."
- shipped-in: `f48ead0e87a0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib system_sandbox`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`.
- Run `gh workflow run ubuntu-system-sandbox-proof.yml --ref develop`. Verify exact artifacts, runner permission changes, AppArmor continuity, and actual sandboxed rendering.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":152389,"agent":"gpt-6.2-sol","at":"2026-12-28T14:34:06.406Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-805781dd-all/noble-sandbox-path-evidence","wallMs":152389}
