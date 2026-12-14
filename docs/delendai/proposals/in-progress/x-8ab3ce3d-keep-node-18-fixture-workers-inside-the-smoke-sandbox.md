---
id: x-8ab3ce3d
title: "Keep Node 18 fixture workers inside the smoke sandbox"
kind: fix
status: in-progress
type: proposal
track: tests
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T07:32:17.005Z
---

# x-8ab3ce3d — Keep Node 18 fixture workers inside the smoke sandbox

## goal

Make the Node 18 offline npm smoke execute its explicit worker fixture and prove the unavailable-worker fallbacks remain untouched.

## why

The hosted Node 18 smoke fails because its inherited environment filter removes SMOKE_MARKER and SMOKE_WORKER, leaving the synthetic explicit worker unable to delegate. This blocks regular bindings CI and release certification.

## non-goals

- Do not change the production environment allowlist or worker selection behavior.
- Do not relax the offline Node 18 package assertions.

## slices

- global_gate: e2e

### S1 — Keep explicit and negative worker fixtures self-contained
- **Status**: pending
- **Files**: `tools/scripts/package/node18-smoke.script.mjs`
- **Gate**: e2e
- **Decisions**: Have fixture wrappers use a sidecar path derived from $0 for call evidence; make the explicit wrapper delegate through a sibling target symlink pointing to the known native worker; assert all three fake fallback wrappers have no sidecar after the negative probe. Preserve Node 18 and existing environment isolation.
- acceptance:
  - "`node tools/scripts/package/node18-smoke.script.mjs` passes under Node 18 using the verified prebuilt worker and engine, with explicit delegation recorded and all three fake fallback sidecars absent."

## acceptance

- `node tools/scripts/package/node18-smoke.script.mjs` passes under Node 18 using the verified prebuilt worker and engine, with explicit delegation recorded and all three fake fallback sidecars absent.
