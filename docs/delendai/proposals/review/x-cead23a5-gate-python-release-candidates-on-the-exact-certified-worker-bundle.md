---
id: x-cead23a5
title: "Gate Python release candidates on the exact certified worker bundle"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:01:22.874Z
---

# x-cead23a5 — Gate Python release candidates on the exact certified worker bundle

## goal

Remove the observed worker-attachment race and make Python-only versions independently publishable through their protected exact component event.

## why

PyPI attempt 52190769009 failed before obtaining credentials because its certified project release had no worker assets while producer 52190755297 was still building them. A Python-only release also cannot rely on a changed TypeScript component.

## non-goals

- No historical retagging or registry writes from tests.
- No duplicate worker archive channel and no weakening of the artifact, source, or consumer checks.

## slices

- global_gate: none

### S1 — Reuse a ready exact worker bundle or wait for its active producer before Python candidate preparation
- **Status**: review
- **Files**: `.github/workflows/registry-candidate.yml`, `new:tools/scripts/package/worker-release-readiness.service.ts`, `new:tools/scripts/package/worker-release-readiness.spec.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`
- **Gate**: type
- **Decisions**: Resolve the unique annotated project tag at the certified Python commit and use canonical release asset identity. Wait only when the exact designated producer remains active, with a bounded timeout. Reject wrong-source, duplicate, or conflicting manifests. Reuse the normal verified worker bundle and keep candidate building and OIDC publication separate.
- acceptance:
  - "Run `bun test tools/scripts/package/worker-release-readiness.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` against delayed attachment, terminal producer failure, already available and conflicting assets, and an exact idempotent retry."
- shipped-in: `fb95a468590b`
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Route Python-only releases through the same certified worker producer
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `new:.github/workflows/publish-project-workers.yml`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/package/worker-release-readiness.service.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Keep one exact project-scoped worker build and protected attachment for overlapping npm and Python events. Use the existing project-only promotion verifier for Python-only release events. Preserve the existing allowlisted GitHub Release assets, main-race protection, no registry work on hourly observers, and no secret access during candidate qualification.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` for combined, Python-only, unchanged, main-race and retry paths. Rehearse the Python-only candidate with actual worker evidence and no registry write."
- shipped-in: `6fe760a63cfa`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/worker-release-readiness.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` against delayed attachment, terminal producer failure, already available and conflicting assets, and an exact idempotent retry.
- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` for combined, Python-only, unchanged, main-race and retry paths. Rehearse the Python-only candidate with actual worker evidence and no registry write.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":889034,"agent":"gpt-6.2-sol","at":"2026-12-28T00:01:29.966Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-cead23a5-all/gate-python-on-certified-worker-assets","wallMs":889034}
