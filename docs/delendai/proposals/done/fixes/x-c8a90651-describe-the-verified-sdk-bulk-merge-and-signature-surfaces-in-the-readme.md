---
id: x-c8a90651
title: "Describe the verified SDK, bulk merge and signature surfaces in the README"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T08:19:37.220Z
shipped-in:
  - "57b23757354ac83edb3f5541824ae10e081dd7b3"
---

# x-c8a90651 — Describe the verified SDK, bulk merge and signature surfaces in the README

## goal

The first README visit exposes all verified source SDKs and directs users to the appropriate merge and optional signing documentation.

## why

Go and .NET now run from the Linux x64 slim archive, ordered file-backed merge is available, and the optional native signature feature has experimental certification and approval evidence. The README still summarizes the earlier product surface.

## non-goals

- Keep the verified platform matrix and lifecycle authority in their existing documents. Keep publication gates and the public API unchanged.

## slices

- global_gate: none

### S1 — Update verified onboarding links and feature status
- **Status**: done
- **Files**: `README.md`
- **Gate**: lint
- **Decisions**: Link to existing working SDK examples, use the canonical support matrix for platform claims, and link to the native signing feature for opt-in usage. Keep verified experimental results separate from stable support in the product language.
- acceptance:
  - "`bun run validate` passes."
  - "`git diff --check` passes and the new local links resolve to the documented SDK guides and native signature entrypoint."
- ledger: {"activeMs":51270,"agent":"gpt-6.2-sol","at":"2026-12-11T08:25:06.270Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c8a90651-S1/document-verified-sdk-and-signature-surfaces","wallMs":51270}
- shipped-in: `e2bbab1b59d1`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 57b23757354a, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Ran in disposable detached checkout at exact merge 57b23757354ac83edb3f5541824ae10e081dd7b3; exit 0, output ends `validate: PASS` and confirms `README relative… (2) Exact first-parent diff-check for 57b23757354ac83edb3f5541824ae10e081dd7b3 exited 0. Exact-commit validator confirms all README local links resolve. Inspected … — Independent review passed at the current delivery merge 57b23757354ac83edb3f5541824ae10e081dd7b3. The README content is identical to the earlier delivery; a2d only moved/updated proposal metadata, but validation and diff-check were rerun directly at this exact merge. Exact detached-checkout validator exit 0 includes README relative links, and exact merge diff-check exit 0. Receipt: .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/readme-exact/x-c8a90651-57b23757.json.
- review-attribution: gpt-6.2-sol from commit 57b23757354a names refs/heads/wip/implement/gpt-6.2-sol/x-c8a90651-S1/document-verified-sdk-and-signature-surfaces (57b23757354ac83edb3f5541824ae10e081dd7b3), opened by gpt-6-luna

## acceptance

- `bun run validate` passes.
- `git diff --check` passes and the new local links resolve to the documented SDK guides and native signature entrypoint.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T08:19:40.891Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c8a90651-all/document-verified-sdk-and-signature-surfaces"}
