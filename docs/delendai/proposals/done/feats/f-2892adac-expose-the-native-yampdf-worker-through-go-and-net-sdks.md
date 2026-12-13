---
id: f-2892adac
title: "Expose the native YamPdf worker through Go and .NET SDKs"
kind: feat
status: done
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T03:07:33.284Z
shipped-in:
  - "324d9e0ab2c6"
  - "0fc63985a4fa"
  - "4e3ac404dcf4"
---

# f-2892adac — Expose the native YamPdf worker through Go and .NET SDKs

## goal

Go and .NET projects can render, merge, inspect, and save through the same bounded native worker using standard runtime libraries and a package-local or explicitly configured worker.

## why

Go and .NET are widely deployed for local services and batch processing yet have no maintained native YamPdf adapter. The shipped framed worker and neutral job schema provide one reusable implementation. The SDKs should execute offline from installed packages and appear in the same capability guide as the existing adapters.

## non-goals

- Do not implement PDF parsing or rendering again in either SDK and do not start a hosted service.
- Do not download binaries during import, implicitly allow network access, add a second toolbox, or publish a package registry release without owner authorization.

## slices

- global_gate: none

### S1 — Implement the Go adapter over the native framed worker
- **Status**: done
- **Files**: `new:product/yampdf/bindings/go/go.mod`, `new:product/yampdf/bindings/go/client.go`, `new:product/yampdf/bindings/go/inline_limits.go`, `new:product/yampdf/bindings/go/process_posix.go`, `new:product/yampdf/bindings/go/process_other.go`, `new:product/yampdf/bindings/go/client_test.go`, `new:product/yampdf/bindings/go/README.md`
- **Gate**: e2e
- **Decisions**: Use Go standard libraries with context deadlines, exact frame parsing, stable errors and explicit worker discovery. Generate byte request guard constants from the neutral schema when wiring the common adapter generator. Test both path and binary forms with exact ordered outputs and no hidden network or binary discovery on import.
- acceptance:
  - "`go test ./...` from product/yampdf/bindings/go runs hermetic framing tests and external native worker parity when the packaged worker is provisioned."
- ledger: {"activeMs":323507,"agent":"gpt-6.2-sol","at":"2026-12-11T04:16:55.507Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-2892adac-S1/go-native-worker-sdk","wallMs":323507}
- shipped-in: `1a310a76c6aa`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 324d9e0ab2c6, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 1/1: (1) Judged delivery 324d9e0ab2c6 (files identical to my inspected tree). Ran go test ./... once in yampdf-toolbox:latest with --network=none and YAMPDF_WORKER=/wor… — go test ./... exit 0 in offline toolbox against the release worker; 0 failures
- review-attribution: gpt-6.2-sol from commit 324d9e0ab2c6 names refs/heads/wip/implement/gpt-6.2-sol/f-2892adac-S3/offline-worker-sdk-distribution (324d9e0ab2c67c33073c2b75e2bb2462538e2950), opened by mai-code-2-flash

### S2 — Implement the .NET adapter over the native framed worker
- **Status**: done
- **Files**: `new:product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `new:product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `new:product/yampdf/bindings/dotnet/src/InlinePdfLimits.g.cs`, `new:product/yampdf/bindings/dotnet/src/README.md`, `new:product/yampdf/bindings/dotnet/smoke/Consumer.csproj`, `new:product/yampdf/bindings/dotnet/smoke/Program.cs`
- **Gate**: e2e
- **Decisions**: Use .NET 10 LTS and its built-in process/JSON APIs. Separate asynchronous cancellation and structured diagnostics from neutral business operations. Allow caller-provided binary memory without staging PDF files. Run an offline consumer fixture against the same native worker.
- acceptance:
  - "`dotnet build product/yampdf/bindings/dotnet/src/YamPdf.csproj` succeeds without warnings on .NET 10."
  - "`dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj -p:YamPdfReleaseVersion=0.1.0` creates a local package with its declared identity, licensed README and explicit version. The offline installed consumer verifies native render, ordered path and byte merge, inspect, atomic save, validation and timeout."
- shipped-in: `f32f8e4e253b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 324d9e0ab2c6, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Judged delivery 324d9e0ab2c6. Ran dotnet build -c Release once in yampdf-toolbox:latest offline: 0 Warning(s), 0 Error(s). (2) Judged delivery 324d9e0ab2c6. dotnet pack -c Release -p:YamPdfReleaseVersion=0.1.0 created /work/product/yampdf/bindings/dotnet/src/bin/Release/YamPdf.0.1.0.nu… — build 0 warnings; pack created YamPdf.0.1.0.nupkg; offline installed consumer passed the full smoke matrix (8 distinct behaviors verified)
- review-attribution: gpt-6.2-sol from commit 324d9e0ab2c6 names refs/heads/wip/implement/gpt-6.2-sol/f-2892adac-S3/offline-worker-sdk-distribution (324d9e0ab2c67c33073c2b75e2bb2462538e2950), opened by mai-code-2-flash

### S3 — Verify Go and .NET SDKs from a clean offline distribution
- **Status**: done
- **DependsOn**: [S1, S2]
- **Files**: `releases/components.json`, `releases/compatibility.json`, `docs/planning/support-matrix.json`, `libs/native/product-path.helper.ts`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `docker/toolbox/Dockerfile`, `product/yampdf/bindings/go/inline_limits.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/InlinePdfLimits.g.cs`
- **Gate**: e2e
- **Decisions**: Register the adapter roots as source-distribution candidates alongside existing languages. Generate their request limits from the same neutral worker schema. Exercise Go and a fresh installed NuGet consumer using one pinned offline toolbox. Keep publication channels inactive until the mechanical adapter release and capability work is complete in a follow-up slice.
- acceptance:
  - "`bun run validate` verifies generated neutral limits and the mechanical compatibility manifest for the registered experimental adapters."
  - "`bun run smoke` extracts the package into a clean directory and verifies the Go and externally installed .NET SDKs with the packaged worker in the offline toolbox."
- shipped-in: `324d9e0ab2c6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0fc63985a4fa, validate exit 0 and tests 26/26 claimed, no recorded run cited; acceptance 2/2: (1) Ran bun run validate once in the review worktree on delivery 0fc63985a4fa: exit 0, validate PASS, including "compatibility manifest matches the repository (no … (2) Ran bun run smoke once in the review worktree after bun run package: exit 0 with "ok TAR extracts cleanly", "ok extracted Go SDK renders, merges and inspects w… — validate exit 0; smoke exit 0 with clean extraction, Go and external-NuGet offline paths exercised against the packaged worker
- review-attribution: gpt-6.2-sol from commit 0fc63985a4fa names refs/heads/wip/implement/gpt-6.2-sol/f-2892adac-S5/version-go-and-dotnet-source-sdk-releases (0fc63985a4fa4132ed1c7b94ade9496f8355d563), opened by mai-code-2-flash

### S4 — Capture deterministic public Go and .NET API snapshots
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `.github/workflows/pr.yml`, `package.json`, `new:product/yampdf/bindings/dotnet/api.snapshot.json`, `new:product/yampdf/bindings/go/api.snapshot.json`, `new:tools/dotnet/api-snapshot/ApiSnapshot.csproj`, `new:tools/dotnet/api-snapshot/Program.cs`, `new:tools/go/api-snapshot/README.md`, `new:tools/go/api-snapshot/cmd/apisnap/main.go`, `new:tools/go/api-snapshot/go.mod`, `new:tools/go/api-snapshot/snapshot.go`, `new:tools/go/api-snapshot/snapshot_test.go`, `new:tools/scripts/release/engine/sdk-api-snapshot.script.ts`, `tools/scripts/release/engine/surface.analyzer.ts`, `new:tools/scripts/release/engine/tests/sdk-api-snapshot.spec.ts`
- **Gate**: e2e
- **Decisions**: Use Go standard AST and type APIs for exported declarations and .NET reflection for declared consumer-visible APIs. The language-native analysis tools live outside distributed bindings and run in the pinned toolbox. Normalize deterministic snapshots for the Release Engine. Preserve generic constraints, base and interface contracts and nullability while excluding private bodies and build paths.
- acceptance:
  - "`bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` regenerates both public API snapshots deterministically using pinned offline toolchains."
  - "`bun test tools/scripts/release/engine/tests/sdk-api-snapshot.spec.ts --bail` proves private/body-only edits preserve the fingerprint and public additions, changes, deprecations, and removals are classified with meaningful stable symbols."
  - "`bun run validate` exits 0."
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/sdk-api-snapshot.spec.ts @d910643
- ledger: {"activeMs":454453,"agent":"gpt-6.2-sol","at":"2026-12-11T08:19:05.453Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-2892adac-S4/track-go-and-dotnet-public-api-snapshots","wallMs":454453}
- shipped-in: `4e3ac404dcf4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/sdk-api-snapshot.spec.ts @d910643
- review-log: approved by mai-code-2-flash — verified at 4e3ac404dcf4, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Ran it once in the review worktree: exit 0. First attempt failed with CS0579 duplicate assembly attributes caused by leftover obj/bin that my own earlier S2 do… (2) Ran it once in the review worktree: exit 0, 3 tests passed, 0 fail, 10 expect() calls (273ms). (3) Ran it once in the review worktree after the snapshot check: exit 0, validate PASS. — snapshot --check exit 0 (clean rerun after clearing my own obj/bin pollution), spec 3/3, validate PASS
- review-attribution: gpt-6.2-sol from commit 4e3ac404dcf4 names refs/heads/wip/implement/gpt-6.2-sol/f-2892adac-S4/track-go-and-dotnet-public-api-snapshots (4e3ac404dcf4e8029011df359d9544c4fe07192a), opened by mai-code-2-flash

### S5 — Version Go and .NET through the shared Git release engine
- **Status**: done
- **DependsOn**: [S4, S3]
- **Files**: `docs/packaging.md`, `releases/compatibility.json`, `releases/components.json`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/release-metadata.service.ts`, `tools/scripts/package/release-metadata.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing planner, snapshots, state, changelogs and exact main promotion proof. Internal Git component tags go/v and dotnet/v advance using the existing lifecycle rules. Registry remains null until separately authorized. Do not generate the nested Go module release tag, invoke NuGet publishing, or infer a registry milestone from a Git-only tag. Build and verify local package versions from the single prepared plan.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests --bail` proves release planning, changelogs, tag selection and reconciliation for registry-null components, without any registry commands or nested Go publication tag."
  - "`bun run release:plan --json` shows deterministic component Git versions derived from reviewed API snapshots and honors the same product lifecycle rules."
  - "`bun run package` and `bun run smoke` verify a clean offline Go and .NET consumer with the prepared component versions."
- ledger: {"activeMs":92656,"agent":"gpt-6.2-sol","at":"2026-12-11T08:22:11.656Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-2892adac-S5/version-go-and-dotnet-source-sdk-releases","wallMs":92656}
- shipped-in: `6e15dd075227`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0fc63985a4fa, validate exit 0 and tests 146/146 claimed, no recorded run cited; acceptance 3/3: (1) Ran it once in the review worktree: exit 0, 146 tests across 11 files, 0 fail, 903 expect() calls (24.83s). (2) Ran it once in the review worktree: exit 0; plan emits component "go" (YamPdf Go SDK, source distribution candidate) and component "dotnet" both with baselineT… (3) Ran bun run package once (exit 0; built dist/yampdf-linux-x64-0.20.0-slim.tar.gz, slim engine NOT bundled) and bun run smoke once (exit 0, 26 ok checks includi… — engine tests 146/146; plan deterministic go/.net Git tags; package+smoke green offline
- review-attribution: gpt-6.2-sol from commit 0fc63985a4fa names refs/heads/wip/implement/gpt-6.2-sol/f-2892adac-S5/version-go-and-dotnet-source-sdk-releases (0fc63985a4fa4132ed1c7b94ade9496f8355d563), opened by mai-code-2-flash

## acceptance

- `go test ./...` from product/yampdf/bindings/go runs hermetic framing tests and external native worker parity when the packaged worker is provisioned.
- `dotnet build product/yampdf/bindings/dotnet/src/YamPdf.csproj` succeeds without warnings on .NET 10.
- `dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj -p:YamPdfReleaseVersion=0.1.0` creates a local package with its declared identity, licensed README and explicit version. The offline installed consumer verifies native render, ordered path and byte merge, inspect, atomic save, validation and timeout.
- `bun run validate` verifies generated neutral limits and the mechanical compatibility manifest for the registered experimental adapters.
- `bun run smoke` extracts the package into a clean directory and verifies the Go and externally installed .NET SDKs with the packaged worker in the offline toolbox.
- `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` regenerates both public API snapshots deterministically using pinned offline toolchains.
- `bun test tools/scripts/release/engine/tests/sdk-api-snapshot.spec.ts --bail` proves private/body-only edits preserve the fingerprint and public additions, changes, deprecations, and removals are classified with meaningful stable symbols.
- `bun run validate` exits 0.
- `bun test tools/scripts/release/engine/tests --bail` proves release planning, changelogs, tag selection and reconciliation for registry-null components, without any registry commands or nested Go publication tag.
- `bun run release:plan --json` shows deterministic component Git versions derived from reviewed API snapshots and honors the same product lifecycle rules.
- `bun run package` and `bun run smoke` verify a clean offline Go and .NET consumer with the prepared component versions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T03:07:36.751Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-2892adac-all/go-dotnet-worker-sdks"}
