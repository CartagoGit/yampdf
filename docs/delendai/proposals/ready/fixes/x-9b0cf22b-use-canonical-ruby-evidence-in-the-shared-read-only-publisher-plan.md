---
id: x-9b0cf22b
title: "Use canonical Ruby evidence in the shared read-only publisher plan"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:18:33.154Z
---

# x-9b0cf22b — Use canonical Ruby evidence in the shared read-only publisher plan

## goal

Accept the dedicated exact RubyGems candidate receipt through the canonical Ruby admission verifier in the shared publisher preflight.

## why

The shared publisher preflight verified exact crates.io, PyPI, NuGet and Maven candidates for PR 110. Its Ruby 0.1.4 request failed with Invalid registry receipt field component, while the canonical hosted Ruby admission for run 52392779887 and promotion 102 verified the same gem, provenance, internal receipt, SBOM and isolated consumers. The shared CLI should project the existing Ruby receipt without requiring a second format or implying write authorization.

## non-goals

- No registry writes, Ruby bootstrap policy changes, new credentials, duplicate receipt format, or public availability claims from private evidence.

## slices

- global_gate: none

### S1 — Reuse exact Ruby candidate admission in the shared planner
- **Status**: pending
- **Files**: `tools/scripts/package/registry-publication-plan.script.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `tools/scripts/package/ruby-registry-admission.script.ts`, `tools/scripts/package/ruby-registry-admission.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the existing Ruby certified bundle admission and archive identity. Keep separate catalog and scope authorization checks. Keep the existing publisher planning behavior for other registries. Report candidate approval separately from public observation.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-plan.spec.ts`; verify exact Ruby receipt read-only preflight, failure for changed archive or provenance and independent scoped publication status."
  - "Run `bun run validate` and replay the read-only Ruby planner against retained run 52392779887 without any registry writes."

## acceptance

- Run `bun test tools/scripts/package/registry-publication-plan.spec.ts`; verify exact Ruby receipt read-only preflight, failure for changed archive or provenance and independent scoped publication status.
- Run `bun run validate` and replay the read-only Ruby planner against retained run 52392779887 without any registry writes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:18:42.464Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9b0cf22b-all/work"}
