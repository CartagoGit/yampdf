---
id: c-61d39924
title: "Make public package security, compatibility, metadata and product acceptance binding repository requirements"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:53:24.127Z
---

# c-61d39924 — Make public package security, compatibility, metadata and product acceptance binding repository requirements

## goal

Record the owner-approved release requirements once in the canonical project policy so every language, registry, CLI, Preview, documentation surface and future component inherits them.

## why

Owner explicitly requested 2026-12-21 that all public packages support the broadest practical language-version range, provide verified security, install and operate correctly, include accurate metadata and links to canonical Pages plus language-specific repository source, and that CLI/Preview work through the actual public SDKs. Owner also reaffirmed that the PDF product core belongs to Rust. Existing policy describes Rust core and TypeScript owner-facing tooling; add acceptance requirements in the canonical policy rather than fork rules across docs.

## non-goals

- No arbitrary migration of approved Preact frontend, owner-facing TypeScript/Bun tooling or idiomatic SDK bindings; no fake GitHub Linguist classification or separate mirror repo. No registry write authority beyond explicitly authorized workflows. No blanket claims of unsupported old runtimes.

## slices

- global_gate: none

### S1 — Amend the single canonical policy for every released ecosystem and maintain the Rust core boundary
- **Status**: review
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `docs/delendai/AGENT-BOOTSTRAP.md`
- **Gate**: type
- **Decisions**: Add explicit product boundary: PDF generation, composition, inspection, signing, validation/security, resource/runtime engine lifecycle and protocol semantics derive from the shared Rust core/neutral contract. Idiomatic bindings handle transport/provisioning and expose host-appropriate API, owner-facing Preact and TypeScript/Bun apps/tools remain sanctioned and reuse shared core; audit and refactor duplicated product behavior rather than duplicate algorithms. Add release acceptance: independent versioned registry identity and metadata, canonical Pages and SDK source links, verified public install and actual PDF/render/export/CLI/Preview paths as applicable, certified oldest practical/current runtime and supported platform matrix, exact archive digests and provider or portable cryptographic provenance, signed dependency SBOM/worker manifest and verification guidance, negative cases and immutable evidence. Any missing failed or external provider-controlled field is explicit, never a false pass. Source of truth is canonical manifest/catalog and certified runtime/public receipts. Document legacy runtime interoperability separately from upstream support and preserve security. Existing owner authorization/approval boundaries preserved. Bootstrap only points to the canonical policy, no duplicated rule text.
- acceptance:
  - "Run `bun run validate` and `git diff --check`; confirm there is one canonical requirement source referenced by agent bootstrap."
  - "Run `delendai proposals board` and review canonical public-matrix, provenance, runtime-floor and registry-metadata proposal coverage; create or amend any missing proposal before declaring closure."
- ledger: {"activeMs":125606,"agent":"gpt-6.2-sol","at":"2026-12-20T23:57:20.606Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-61d39924-S1/distribution-quality-policy","wallMs":125606}
- shipped-in: `91ad272e6fc2`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate` and `git diff --check`; confirm there is one canonical requirement source referenced by agent bootstrap.
- Run `delendai proposals board` and review canonical public-matrix, provenance, runtime-floor and registry-metadata proposal coverage; create or amend any missing proposal before declaring closure.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T23:53:29.483Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-61d39924-all/work"}
