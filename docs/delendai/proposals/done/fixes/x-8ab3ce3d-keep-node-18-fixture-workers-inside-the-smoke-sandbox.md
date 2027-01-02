---
id: x-8ab3ce3d
title: "Keep Node 18 fixture workers inside the smoke sandbox"
kind: fix
status: done
type: proposal
track: tests
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T07:32:17.005Z
shipped-in:
  - "b2518ce60414"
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
- **Status**: done
- **Files**: `tools/scripts/package/node18-smoke.script.mjs`
- **Gate**: e2e
- **Decisions**: Have fixture wrappers use a sidecar path derived from $0 for call evidence; make the explicit wrapper delegate through a sibling target symlink pointing to the known native worker; assert all three fake fallback wrappers have no sidecar after the negative probe. Preserve Node 18 and existing environment isolation.
- acceptance:
  - "`node tools/scripts/package/node18-smoke.script.mjs` passes under Node 18 using the verified prebuilt worker and engine, with explicit delegation recorded and all three fake fallback sidecars absent."
- ledger: {"activeMs":564924,"agent":"gpt-6-luna","at":"2026-12-14T07:53:25.924Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-8ab3ce3d-S1/node18-fixture-sidecars","wallMs":564924}
- shipped-in: `b2518ce60414`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b2518ce60414, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Ran the exact command under fnm exec --using=18.20.8 (Node v18.20.8, the scripts own major-version guard passed) with YAMPDF_CHROME pointing at the explicitly … — Candidate b2518ce60414 verified ancestor of G40 HEAD. The smoke is fully offline (npm pack/install in a temp HOME with PATH limited to the Node18 bin) so the five concurrent bun test suites on the box did not affect it. TS binding dist rebuilt in-unit as prerequisite (build-ts-binding.script.ts). Gate e2e satisfied by the scripts own exit code and assertions.

## acceptance

- `node tools/scripts/package/node18-smoke.script.mjs` passes under Node 18 using the verified prebuilt worker and engine, with explicit delegation recorded and all three fake fallback sidecars absent.
