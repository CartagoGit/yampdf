---
id: d-00cda308
title: "README status reflects the implemented Rust core (S0-S11)"
kind: docs
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T16:15:27.611Z
last-transition-id: f0540bfe-f71d-4b04-827e-21f9cab52358
last-correlation-id: f0540bfe-f71d-4b04-827e-21f9cab52358
last-transition-from: in-progress
last-transition-at: 2026-12-03T16:18:03.635Z
shipped-in:
  - "5e89cf22b427"
---

# d-00cda308 — README status reflects the implemented Rust core (S0-S11)

## goal

Update the README status line and architecture paragraph to state the Rust core is implemented and consumed by bindings + preview, with S12 next; keep the honest pre-alpha/registry/Linux-only caveats.

## why

Owner: 'sigo viendo todo el proyecto en ts'. After f-e085b12e the production core IS Rust; the README still described the provisional TS core as the implementation. Docs must match reality.

## non-goals

- No code changes
- No version bump (rides the next release)

## slices

- global_gate: none

### S1 — README status + architecture paragraph
- **Status**: done
- **Files**: `README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with README.md stating the Rust core is implemented (S0-S11), bindings/preview consume it, TS core is parity oracle only, S12 next, Linux x64 measured / macOS-Windows unverified / no registry publication"
- shipped-in: `5e89cf22b427`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 5e89cf22b427, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: validate PASS (23 ok checks); README claims verified against rust-core sources (planner/pdf/worker/compose_service.rs present on origin/develop), b… — docs-only, independently verified: README line 7 status matches reality; merge 5e89cf22 landed, reconcile merge 10c3be4 carries submit

## acceptance

- `bun run validate` exits 0 with README.md stating the Rust core is implemented (S0-S11), bindings/preview consume it, TS core is parity oracle only, S12 next, Linux x64 measured / macOS-Windows unverified / no registry publication
