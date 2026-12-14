---
id: f-57535bd3
title: "Prepare a verifiable manifest for future GitHub Release downloads"
kind: feat
status: in-progress
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T17:48:11.580Z
---

# f-57535bd3 — Prepare a verifiable manifest for future GitHub Release downloads

## goal

Bind optional downloadable packages to the exact certified component releases, with an offline terminal plan and a documented owner-controlled handoff.

## why

A package published to an approved registry may also be offered as a verified GitHub Release download. GitHub stores release assets separately from source history, accepts up to 1000 per release, and requires each file to be smaller than 2 GiB. Candidate archives are currently expiring Actions artifacts. Release notes should point to the exact component download and registry version while the product release aggregates component links without duplicating files.

## non-goals

- Use credentials, attach assets to a real release, publish to a registry, change immutable releases or deploy applications
- Commit binaries to source history or incorporate uploads into the ordinary Git tag command

## slices

- global_gate: none

### S1 — Plan component release downloads from certified candidate receipts
- **Status**: pending
- **Files**: `docs/distribution.md`, `new:tools/scripts/package/release-download-plan.script.ts`, `new:tools/scripts/package/release-download-plan.spec.ts`
- **Gate**: type
- **Decisions**: Begin after f-c2aa140c lands. Use its production staging output and the existing candidate receipt and provenance verifier. Provide a standalone offline planner callable from the terminal. Emit deterministic archive name, byte size, SHA-256, component tag, exact promoted commit and registry release reference. Exclude upload-only intermediates, temporary signing keys and duplicate assets. Reserve companion checksum and provenance entries in the per-release asset count. Reject commit or version mismatches, filename collisions, missing or tampered archives, and plans beyond documented GitHub limits before any future handoff. Document draft-before-publication for immutable releases and link to https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases and https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository. Owner authorization is required for a separate publishing implementation and for any actual uploads.
- acceptance:
  - "`bun test tools/scripts/package/release-download-plan.spec.ts --bail` verifies deterministic planning, correct receipt and promotion mapping, rejected collisions and tampering, GitHub limits, and zero forge writes."
  - "`bun tools/scripts/package/release-download-plan.script.ts --help`, `bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/package/release-download-plan.spec.ts @dbc3c67

## acceptance

- `bun test tools/scripts/package/release-download-plan.spec.ts --bail` verifies deterministic planning, correct receipt and promotion mapping, rejected collisions and tampering, GitHub limits, and zero forge writes.
- `bun tools/scripts/package/release-download-plan.script.ts --help`, `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T17:48:21.070Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-57535bd3-all/work"}
