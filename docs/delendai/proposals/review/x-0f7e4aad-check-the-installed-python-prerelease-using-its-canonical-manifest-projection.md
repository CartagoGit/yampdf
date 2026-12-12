---
id: x-0f7e4aad
title: "Check the installed Python prerelease using its canonical manifest projection"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T18:20:06.067Z
---

# x-0f7e4aad — Check the installed Python prerelease using its canonical manifest projection

## goal

Accept the exact wheel and sdist version produced by Python packaging for alpha and beta candidates while preserving the one canonical release ledger identity and exact offline consumer proof.

## why

The prepared alpha ebeb80d34bc7bd26b82e16faae35468b14bfe5bc passed full validation. In the network-isolated current toolbox, Python built and checked yampdf-0.11.0a1 wheel and sdist and installed the wheel. The consumer rejected its version because the harness passed canonical 0.11.0-alpha.1 to importlib.metadata comparison. PHP, Go and npm already proved their exact alpha artifacts in the same rehearsal.

## non-goals

- Changing Python published package metadata or release ledger format
- Relaxing version equality or archive SHA verification
- Publishing any package

## slices

- global_gate: none

### S1 — Verify the installed PEP 440 version against the canonical candidate
- **Status**: review
- **Files**: `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the Release Engine's shared projection when passing the expected installed Python version to the real consumer. Keep receipt.version in canonical SemVer and keep the exact version, license and worker checks. Exercise stable and pre-release identities.
- acceptance:
  - "`bun test tools/scripts/package/registry-candidate.spec.ts --bail` proves stable and alpha/beta expected identities and existing receipt guarantees."
  - "`bun tools/scripts/package/registry-candidate.script.ts --prepare-component=python` and `bun tools/scripts/package/registry-candidate.script.ts --verify-component=python` pass in the existing toolbox without network on a locally prepared alpha."
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @e9924f4
- ledger: {"activeMs":134330,"agent":"gpt-6.2-sol","at":"2026-12-12T18:28:40.330Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-0f7e4aad-S1/check-the-installed-python-prerelease-using-its","wallMs":134330}
- shipped-in: `8b6fef911f90`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail tools/scripts/package/registry-candidate.spec.ts @e9924f4

## acceptance

- `bun test tools/scripts/package/registry-candidate.spec.ts --bail` proves stable and alpha/beta expected identities and existing receipt guarantees.
- `bun tools/scripts/package/registry-candidate.script.ts --prepare-component=python` and `bun tools/scripts/package/registry-candidate.script.ts --verify-component=python` pass in the existing toolbox without network on a locally prepared alpha.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T18:20:15.043Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0f7e4aad-all/work"}
