---
id: d-c8b256df
title: "Document the post-v0.6.0 work — Release Engine, current libraries, legibility"
kind: docs
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T03:44:06.445Z
last-transition-id: 5a7ee971-fd9e-4f33-91a3-c95fc7785f3a
last-correlation-id: 5a7ee971-fd9e-4f33-91a3-c95fc7785f3a
last-transition-from: in-progress
last-transition-at: 2026-12-04T03:57:44.143Z
shipped-in:
  - "40439a86f44fe653930f908fb4e4cf258de7e359"
---

# d-c8b256df — Document the post-v0.6.0 work — Release Engine, current libraries, legibility

## goal

Record honestly everything that landed after v0.6.0: the Release Engine (per-component versions decided mechanically), the current libraries, the parity gates that now judge the real worker surface, the per-job toolbox rule in the CI audit and the preview legibility fix — and point the README at the versioning model.

## why

CHANGELOG.md stopped at [0.6.0] while four reviewed changes landed afterwards, so the repository's own history understated its state. The owner's rule is that the repository must read as the truth of the product; a release-notes gap is a real defect, not a cosmetic one.

## non-goals

- No version bump — this documents what is already landed; the next release is decided by the Release Engine
- No behaviour change
- No registry publication

## slices

- global_gate: lint

### S1 — CHANGELOG [Unreleased] + README status and versioning link
- **Status**: done
- **Files**: `CHANGELOG.md`, `README.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "CHANGELOG.md has an [Unreleased] section that records the Release Engine, the version-honesty gate, the contrast gate, the current libraries (lopdf 0.47, tungstenite 0.30, base64 0.23, sha2 0.11, actions checkout v7 + cache v6), the parity gates judging the native worker, the per-job toolbox rule and the preview legibility fix — and states that nothing is published to a registry yet"
  - "README.md links docs/versioning.md in the documentation table and its status line mentions the Release Engine, the mechanical version decision and the current libraries"
  - "`bun run validate` exits 0 and the README links still resolve"
- shipped-in: `56c302d979cf`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at 40439a86f44f, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 3/3: (1) CHANGELOG.md [Unreleased] confirmed: Release Engine scripts present (tools/scripts/release/engine/{plan,prepare,changelog}.script.ts); version-honesty gate at … (2) README.md line 56 links docs/versioning.md with description 'How each component is versioned and how a release is decided (Release Engine)'; status line (line … (3) bun install --frozen-lockfile exit 0; bun run validate PASS (exit 0) with 'release engine registry, policy and ledger agree' as last ok; bunx tsc --noEmit exit…

## acceptance

- CHANGELOG.md has an [Unreleased] section that records the Release Engine, the version-honesty gate, the contrast gate, the current libraries (lopdf 0.47, tungstenite 0.30, base64 0.23, sha2 0.11, actions checkout v7 + cache v6), the parity gates judging the native worker, the per-job toolbox rule and the preview legibility fix — and states that nothing is published to a registry yet
- README.md links docs/versioning.md in the documentation table and its status line mentions the Release Engine, the mechanical version decision and the current libraries
- `bun run validate` exits 0 and the README links still resolve
