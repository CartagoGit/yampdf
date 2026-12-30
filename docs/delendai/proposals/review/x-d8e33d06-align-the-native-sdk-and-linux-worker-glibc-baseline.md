---
id: x-d8e33d06
title: "Align the native SDK and Linux worker glibc baseline"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:32:17.469Z
---

# x-d8e33d06 — Align the native SDK and Linux worker glibc baseline

## goal

Prevent weak version warnings in C and C++ applications on the shared Linux baseline.

## why

The certified 0.19.3 SDK from Ubuntu 24.04 references weak pidfd_spawnp and pidfd_getpid at GLIBC_2.39. Both C99 and C++11 render on the glibc 2.36 toolbox but the loader emits warnings. Worker builds already restrict symbols to 2.35.

## non-goals

- Do not mutate historical signed archives or expand advertised platform coverage.

## slices

- global_gate: none

### S1 — Apply the worker symbol check to both binaries before staging a native SDK
- **Status**: review
- **Files**: `.github/workflows/publish-native-sdk.yml`, `tools/scripts/package/worker-artifacts.script.ts`, `tools/scripts/package/worker-artifacts.spec.ts`
- **Gate**: type
- **Decisions**: Build with the same runner as the glibc x64 worker. Inspect every version requirement including weak symbols. Keep the existing consumer and signing gates.
- acceptance:
  - "Run `bun test tools/scripts/package/worker-artifacts.spec.ts` and validate workflow consistency."
  - "Run `bun run validate` and confirm the new check rejects the 0.19.3 public archive and accepts baseline-compatible ELF objects."
- shipped-in: `e6b9f117d9ac`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/package/worker-artifacts.spec.ts` and validate workflow consistency.
- Run `bun run validate` and confirm the new check rejects the 0.19.3 public archive and accepts baseline-compatible ELF objects.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":211516,"agent":"gpt-6.3-astra","at":"2026-12-30T02:32:23.305Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-d8e33d06-all-G2/native-sdk-glibc-baseline","wallMs":211516}
