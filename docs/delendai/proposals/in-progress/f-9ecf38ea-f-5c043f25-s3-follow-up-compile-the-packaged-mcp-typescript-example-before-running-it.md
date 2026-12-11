---
id: f-9ecf38ea
title: "f-5c043f25 S3 follow-up: Compile the packaged MCP TypeScript example before running it"
kind: feat
status: in-progress
type: proposal
track: packaging
date: 2026-12-11
follows: f-5c043f25 S3
---

# f-9ecf38ea — f-5c043f25 S3 follow-up: Compile the packaged MCP TypeScript example before running it

## goal

Deliver f-5c043f25 S3, which was added while f-5c043f25 was in review:

- The original TypeScript resource compiles against extracted declarations, then emits a one-page qpdf-valid PDF under Node 18 without a network in `bun run smoke:mcp`.: S3 was added while f-5c043f25 was in review

## why

A proposal in review never returns to work: f-5c043f25 S3 is delegated here (follow-up), so the rest of f-5c043f25 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-5c043f25: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Compile the packaged MCP TypeScript example before running it
- **Status**: pending
- **Files**: `apps/yampdf-mcp/tests/archive-smoke.helper.ts`, `package.json`
- **Gate**: bun run validate
- **Decisions**: none
- acceptance:
  - "The original TypeScript resource compiles against extracted declarations, then emits a one-page qpdf-valid PDF under Node 18 without a network in `bun run smoke:mcp`. — proven by a spec `delendai work deliver` runs"

## acceptance

- The original TypeScript resource compiles against extracted declarations, then emits a one-page qpdf-valid PDF under Node 18 without a network in `bun run smoke:mcp`.
