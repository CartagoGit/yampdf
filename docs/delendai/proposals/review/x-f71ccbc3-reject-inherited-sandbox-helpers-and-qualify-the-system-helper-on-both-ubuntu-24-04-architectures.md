---
id: x-f71ccbc3
title: "Reject inherited sandbox helpers and qualify the system helper on both Ubuntu 24.04 architectures"
kind: fix
status: review
type: proposal
track: runtime
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T14:23:22.056Z
---

# x-f71ccbc3 — Reject inherited sandbox helpers and qualify the system helper on both Ubuntu 24.04 architectures

## goal

Close the direct-worker environment bypass and exercise the real npm candidate plus verified managed engine on native Ubuntu 24.04 with the host restrictions still active.

## why

The first system-helper change sets a validated path on opt-in but the direct Rust render process can inherit an unchecked CHROME_DEVEL_SANDBOX without opt-in. The documented host configuration also needs an empirical candidate consumer before release.

## non-goals

- Publishing a package, deploying, changing Ubuntu AppArmor or kernel policies, assuming published npm compatibility, or selecting the helper automatically.

## slices

- global_gate: none

### S1 — Control the browser child environment and run the verified Ubuntu candidate proof
- **Status**: review
- **DependsOn**: [x-62070184]
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `new:.github/workflows/ubuntu-system-sandbox-proof.yml`, `docs/engine-management.md`
- **Gate**: type
- **Decisions**: Remove arbitrary inherited CHROME_DEVEL_SANDBOX from the owned browser child. Apply only the canonical path validated by the opt-in. Test the prepared npm artifact and matching worker against the repository-pinned headless renderer on hosted Ubuntu 24.04. Install a pinned vendor package via the runner's ordinary installer only after archive verification, verify the installed helper matches the package, and leave the host restrictions enabled. This is a private candidate proof.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib render_service::tests`, `bun run validate` and `bun tools/scripts/ci/workflows.script.ts`."
  - "Run `gh workflow run ubuntu-system-sandbox-proof.yml --ref develop`. Verify both exact native job artifacts show their npm candidate and verified renderer produced the expected PDF, and confirm the host restrictions remained enabled."
- shipped-in: `c14fbc2156e6`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib render_service::tests`, `bun run validate` and `bun tools/scripts/ci/workflows.script.ts`.
- Run `gh workflow run ubuntu-system-sandbox-proof.yml --ref develop`. Verify both exact native job artifacts show their npm candidate and verified renderer produced the expected PDF, and confirm the host restrictions remained enabled.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":186617,"agent":"gpt-6.2-sol","at":"2026-12-28T14:23:28.383Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-f71ccbc3-all/noble-sandbox-candidate-proof","wallMs":186617}
