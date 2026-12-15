---
id: x-589a61ea
title: "x-94958ea1 S1 follow-up: Generate and enforce the worker allowlist in all three remaining SDKs"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
follows: x-94958ea1 S1
shipped-in:
  - "1a7b57bd4688"
---

# x-589a61ea — x-94958ea1 S1 follow-up: Generate and enforce the worker allowlist in all three remaining SDKs

## goal

Meet the criteria mai-code-2 found unmet in x-94958ea1 S1:

- `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering.: Exact integration merge 32866f361d2acf7d52e565b7b4c61f2817f2b0de does not add or run Go or .NET consumer probes in the native Windows job (.github/workflows/native-consumer.yml); its Windows Java installed smoke tests worker discovery and merge/inspect only, with no mixed-case platform-variable, unrelated-key filtering, or signer-marker assertion. The exact-SHA run 49287361488 is still in progress, but its declared Windows steps cannot satisfy those missing Go/.NET and filtering checks. Required: execute Windows-native archived/package Go and .NET consumers (plus Java installed mode) with mixed-case allowed platform values, explicit worker selection, and unrelated/signer sentinels asserted absent in the child.

## why

The review of x-94958ea1 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-94958ea1: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Generate and enforce the worker allowlist in all three remaining SDKs
- **Status**: done
- **Files**: `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `new:product/yampdf/bindings/go/worker_environment.go`, `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerEnvironmentConstant.java`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `new:product/yampdf/bindings/dotnet/src/WorkerEnvironment.g.cs`, `tools/scripts/bindings/worker-environment.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/package/portable-language-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`, `docs/planning/05-runtime-security.md`, `tools/scripts/package/java-sdk-smoke.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":153304,"agent":"gpt-5.6-luna","at":"2026-12-14T12:45:34.304Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-589a61ea-S1/windows-sdk-worker-allowlist","wallMs":153304}
- shipped-in: `1a7b57bd4688`
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-a8bdb783
- review-log: requested_changes by mai-code-2-flash — Windows job fails on develop: run 49296782221 step18 cannot find symbol WorkerTransportService.projectWorkerEnvironment (YamPdfClientTest.java:155/161); the method exists only in the test - no commit adds it to WorkerTransportService.java - so the test cannot compile and the required Windows-job evidence cannot exist. Deliver the missing projectWorkerEnvironment(Map,boolean) (mixed-case platform canonicalization, explicit worker selection, unrelated-key filtering), land on develop, re-dispatch native-consumer.yml, attach the green Windows job.; unmet: `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering. — proven by a spec `delendai work deliver` runs => Windows native job fails: Java test compiles against a never-delivered method (projectWorkerEnvironment missing from WorkerTransportService.java); run 49296782221 step18 'Exercise automatic Java worker resolution' fails with cannot find symbol at YamPdfClientTest.java:155/161 and compile separate consumer failed, so java-sdk-smoke --installed and the Go/.NET probes never run.

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering.
