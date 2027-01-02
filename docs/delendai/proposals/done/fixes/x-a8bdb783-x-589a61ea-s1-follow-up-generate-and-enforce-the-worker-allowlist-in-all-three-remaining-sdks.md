---
id: x-a8bdb783
title: "x-589a61ea S1 follow-up: Generate and enforce the worker allowlist in all three remaining SDKs"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
follows: x-589a61ea S1
shipped-in:
  - "6f0f0f5bf9dc"
---

# x-a8bdb783 — x-589a61ea S1 follow-up: Generate and enforce the worker allowlist in all three remaining SDKs

## goal

Meet the criteria mai-code-2-flash found unmet in x-589a61ea S1:

- `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering. — proven by a spec `delendai work deliver` runs: Windows native job fails: Java test compiles against a never-delivered method (projectWorkerEnvironment missing from WorkerTransportService.java); run 49296782221 step18 'Exercise automatic Java worker resolution' fails with cannot find symbol at YamPdfClientTest.java:155/161 and compile separate consumer failed, so java-sdk-smoke --installed and the Go/.NET probes never run.

## why

The review of x-589a61ea S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-589a61ea: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Generate and enforce the worker allowlist in all three remaining SDKs
- **Status**: done
- **Files**: `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `new:product/yampdf/bindings/go/worker_environment.go`, `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerEnvironmentConstant.java`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `new:product/yampdf/bindings/dotnet/src/WorkerEnvironment.g.cs`, `tools/scripts/bindings/worker-environment.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/package/portable-language-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`, `docs/planning/05-runtime-security.md`, `tools/scripts/package/java-sdk-smoke.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering. — proven by a spec `delendai work deliver` runs — proven by a spec `delendai work deliver` runs"
- shipped-in: `6f0f0f5bf9dc`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 6f0f0f5bf9dc, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) LOCAL: ran the exact named command in the yampdf-toolbox container (Temurin21 + mvn) against the G56 tree at shipped-in with the pinned tools.jackson JAR (jack… — Gate type satisfied: local installed-Java smoke ALL PASS (toolbox container; no host JDK) plus the full hosted native-consumer matrix green at the delivery. Candidate6f0f0f5bf9dc verified ancestor of both G56 HEAD and the run head. Prerequisites: bun install --frozen-lockfile (G56 typecheck first hit the TS7026 staleness class and went green post-install), cargo build --offline --locked --release --bin yampdf-worker (1m8s), pinned Jackson Core JAR downloaded from the google maven-central mirror at the tools/jackson path the workflow uses. validate PASS exit0, typecheck exit0. This delivery is the reconciliation of the WorkerTransportService.projectWorkerEnvironment API mismatch that broke run49298548595 earlier today.

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering. — proven by a spec `delendai work deliver` runs
