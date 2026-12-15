---
id: x-94958ea1
title: "Apply the common worker environment to the Go, Java and .NET SDKs"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T05:36:09.801Z
shipped-in:
  - "95fe2b392e81"
---

# x-94958ea1 — Apply the common worker environment to the Go, Java and .NET SDKs

## goal

Apply the same purpose-specific native worker environment in Go, Java and .NET as in the other SDKs, with tests from actual installed or archived packages.

## why

The x-05f19732 worker environment policy prevents unrelated settings from reaching a TypeScript, Python or PHP child. The Go, Java and .NET subprocess launchers still inherit the caller environment. Complete policy parity by projecting the same canonical worker keys and preserving explicit worker selection, supported OS variables and existing cancellation behavior. Implement after x-05f19732 S2 lands so there is one policy source.

## non-goals

- Changing the worker wire protocol, adding signing operations to SDKs, changing publication configuration or creating a second toolbox.

## slices

- global_gate: none

### S1 — Generate and enforce the worker allowlist in all three remaining SDKs
- **Status**: done
- **Files**: `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `new:product/yampdf/bindings/go/worker_environment.go`, `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerEnvironmentConstant.java`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `new:product/yampdf/bindings/dotnet/src/WorkerEnvironment.g.cs`, `tools/scripts/bindings/worker-environment.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/package/portable-language-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`, `docs/planning/05-runtime-security.md`, `tools/scripts/package/java-sdk-smoke.script.ts`
- **Gate**: type
- **Decisions**: Generate ordered worker keys from product/yampdf/core/toolchain/worker-environment.json and check those generated files in the existing validator. Pass filtered values through the OS-specific process APIs, using canonical names and preserving Windows case-insensitive lookup. Maintain default worker discovery, explicit path, offline and temporary/cache values, cancellation and exit behavior. Include generated Java constants in the compiled portable JAR. Use harmless sentinel values in controlled subprocess fixtures. Linux archive smokes launch the SDKs against a synthetic worker; the native Windows job builds the same Go test fixture as an executable and passes it by explicit path to Java and .NET, verifying allowed values and marker rejection in the actual child. The Go test executable remains CI-only and is not shipped. These bindings have no SDK signing API, so signer configuration is outside their worker environment.
- acceptance:
  - "`bun tools/scripts/bindings/worker-environment.script.ts --check` verifies Go, Java and .NET projections against the canonical policy."
  - "`bun run package` and `bun run smoke` compile, include and test the generated files in the portable Go module, Java JAR and local NuGet package. The archived consumers preserve offline and temporary controls while omitting unrelated and signer markers."
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering."
  - "`bun run typecheck` and `bun run validate` succeed."
- shipped-in: `95fe2b392e81`
- ledger: {"activeMs":510000,"agent":"gpt-5.6-luna","at":"2026-12-14T12:17:04.928Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-94958ea1-S1/apply-the-common-worker-environment-to-the-go","wallMs":510000}
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2
- follow-up: x-589a61ea
- review-log: requested_changes by mai-code-2 — Scoped MAI Code 2 request-changes at exact integration merge 32866f361d2acf7d52e565b7b4c61f2817f2b0de. The generated projections exactly match canonical worker-environment.json and the --check exits 0, but acceptance 3 is unmet. No claim is made for all platforms from Linux; no production files were edited and no other proposal or release was touched.; unmet: `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering. => Exact integration merge 32866f361d2acf7d52e565b7b4c61f2817f2b0de does not add or run Go or .NET consumer probes in the native Windows job (.github/workflows/native-consumer.yml); its Windows Java installed smoke tests worker discovery and merge/inspect only, with no mixed-case platform-variable, unrelated-key filtering, or signer-marker assertion. The exact-SHA run 49287361488 is still in progress, but its declared Windows steps cannot satisfy those missing Go/.NET and filtering checks. Required: execute Windows-native archived/package Go and .NET consumers (plus Java installed mode) with mixed-case allowed platform values, explicit worker selection, and unrelated/signer sentinels asserted absent in the child.

## acceptance

- `bun tools/scripts/bindings/worker-environment.script.ts --check` verifies Go, Java and .NET projections against the canonical policy.
- `bun run package` and `bun run smoke` compile, include and test the generated files in the portable Go module, Java JAR and local NuGet package. The archived consumers preserve offline and temporary controls while omitting unrelated and signer markers.
- `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` and the Go and .NET consumer probes run in the native Windows job and preserve mixed-case platform values, explicit worker selection and unrelated-key filtering.
- `bun run typecheck` and `bun run validate` succeed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T05:36:15.957Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-94958ea1-all-G2/worker-env-go-java-dotnet"}
