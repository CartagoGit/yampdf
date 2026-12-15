---
id: f-07862b14
title: "Render Preview finals through the installed .NET SDK"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:46:37.317Z
shipped-in:
  - "513eef32bd23"
---

# f-07862b14 — Render Preview finals through the installed .NET SDK

## goal

After the 0.32 release, enable **Render PDF** with the installed YamPdf .NET SDK for neutral `render` jobs on Linux x64 glibc with the pinned .NET 10 runtime in the existing toolbox. Publish the rendered PDF through the established staged final flow and show the actual SDK, runtime, platform, worker and engine in Summary.

## why

The public `.NET` client already exposes `RenderAsync(JsonObject)` in `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`. The NuGet rehearsal in `tools/scripts/package/registry-candidate.script.ts` consumes an exact package in clean .NET 8, 10 and 11 projects for merge operations. An offline Linux x64 consumer installed NuGet 0.2.2 packed from the protected 0.32.0 source and used `RenderAsync` on .NET 10.0.16 with the release workflow’s certified 0.32.0 Linux x64 glibc worker. It produced a valid one-page PDF in a network-isolated toolbox. Preview currently certifies installed TypeScript, JavaScript, Python and PHP for final rendering. Reuse the execution and release proof from `f-3918e099`, `f-60715921` and `f-698abff8`, and the installed NuGet preparation established by `c-679b148f`.

## non-goals

- Go, Java, new registries, package publication and deployments.
- C# projection callbacks, file-backed output, merge, repeat and renderBatch through the .NET execution selector.
- Preview runtime claims for .NET 8 or 11, Windows, macOS, arm64, or runtimes outside the pinned toolbox. The standalone NuGet compatibility matrix keeps its own evidence.

## slices

- global_gate: none

### S1 — Execute and certify the installed .NET Render binding
- **Status**: done
- **DependsOn**: [r-b953c72d S1]
- **Files**: `product/yampdf/bindings/dotnet/capability.json`, `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `product/yampdf/bindings/capability.schema.json`, `apps/preview/src/server/sdk-execution.service.ts`, `apps/preview/src/server/sdk-execution-config.service.ts`, `apps/preview/src/server/projection-resource.service.ts`, `apps/preview/src/server/projection-boundary.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/domain/document-publication.model.ts`, `tools/scripts/package/preview-project-rehearsal.service.ts`, `tools/scripts/package/preview-sdk-proof.service.ts`, `tools/scripts/package/preview-sdk-proof.script.ts`, `tools/scripts/package/preview-sdk-proof-gate.service.ts`, `tools/scripts/package/preview-sdk-proof-gate.spec.ts`, `tools/scripts/package/preview-sdk-proof-receipt.spec.ts`, `new:apps/preview/sdk-execution/dotnet/PreviewDotnetRender.csproj`, `new:apps/preview/sdk-execution/dotnet/Program.cs`, `.github/workflows/preview-sdk-proof.yml`, `apps/preview/tests/sdk-execution.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/projection-boundary.spec.ts`, `new:apps/preview/tests/sdk-proof.helper.ts`
- **Gate**: e2e
- **Decisions**: Extend the existing offline package proof with the exact NuGet candidate archive, package ID, version, revision and SHA-256. Restore a fixed Preview-owned `net10.0` launcher against that archive in the pinned toolbox. Use the same verified launcher in the development setup and packaged proof. Verify the installed SDK DLL against the archive and record hashes for the launcher, its dependency and runtime configuration, and the SDK DLL. Associate the descriptor with the verified candidate and the immutable toolbox image identity. Derive and verify assembly version evidence against the package metadata.
Stage the verified files in the server-owned run directory and execute a fixed `dotnet exec` invocation against the read-only staged files. Call `YamPdfClient.RenderAsync` with the validated neutral job. Reuse the bounded output envelope and execution receipt. Report the measured .NET version, OS and architecture. Measure the genuine launcher within the existing network, filesystem, process, memory and deadline controls. Resolve internal runtime commands exhaustively and classify the installed-runtime path independently of user-selectable projection runtimes. Keep the public projection runtime allowlist independent of this installed SDK runner and validate the selection before invoking callbacks.
Allow the installed .NET runtime on the existing local-worker code-example descriptor without adding an executable projection transport. Enable `.NET` only for `render` once the verified installation is configured. Preserve its existing code-example capability. Bind the execution receipt to the exact neutral job, candidate archive, staged installer files, toolbox image, worker, engine, staged PDF and final publication. Reject unsupported operations and unavailable or altered installations without substituting a native render.
- acceptance:
  - "With `YAMPDF_SDK_EXECUTION_PROOF=package`, `YAMPDF_SDK_EXECUTION_TEST_PLAN="$PLAN"` and `YAMPDF_PREVIEW_SDK_TEST_MANIFEST="$MANIFEST"` from the exact candidate, `bun test --reporter=junit --reporter-outfile="$JUNIT" apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/browser.spec.ts --bail` passes. Feed the actual JUnit to `bun tools/scripts/package/preview-sdk-proof.script.ts --output "$PROOF_DIR" --record-junit "$JUNIT"`. The recorder requires executed, named .NET cases and associated receipts and rejects fixtures with absent or skipped cases. A distinct one-page render fixture from the installed NuGet SDK matches the core's page count, boxes and page raster on Linux x64 with .NET 10. The receipt records the measured runtime and the SDK, launcher, worker, engine, job and PDF identities."
  - "The packaged browser case selects `.NET` and commits the rendered PDF. Observe `sdkExecution=dotnet` and independently correlate the authenticated container `dotnet exec` invocation to the same job. A native control renders the same job successfully even when the SDK-only negative cases must reject. Summary shows the actual execution and the open and download responses have the committed PDF hash. Changing only the example or export language does not dispatch a new final render. Existing packaged SDK execution cases remain green."
  - "Run `bun test apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/projection-boundary.spec.ts --bail`. Missing installation, an altered staged SDK or launcher, a mismatched runtime, and `repeat`, `renderBatch`, `merge` and file-backed output each fail closed. The final session remains on the previous publication and a .NET identifier cannot authorize a C# projection. The fixture verifies the package from the candidate and measures the runtime inside the pinned toolbox."
  - "The existing release proof carries the NuGet archive and additional execution inputs in its fingerprint and rejects missing or mismatched evidence. Run `bun test tools/scripts/package/preview-sdk-proof-gate.spec.ts tools/scripts/package/preview-sdk-proof-receipt.spec.ts apps/preview/tests/projection-boundary.spec.ts --bail`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 3 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 4 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @1533140
- ledger: {"activeMs":940418,"agent":"gpt-6.2-sol","at":"2026-12-15T21:34:31.418Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-07862b14-S1/render-preview-finals-through-the-installed-net","wallMs":2281418}
- shipped-in: `513eef32bd23`
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 3 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 4 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @1533140
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 3 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 4 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @1533140
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 3 pass apps/preview/tests/sdk-execution.spec.ts @1533140
- criterion-evidence: 4 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @1533140
- review-log: approved by mai-code-2-flash — verified at 513eef32bd23, validate exit 0 and tests 87/87 claimed, no recorded run cited; acceptance 4/4: (1) The actual 87/0/1200 JUnit was inspected, including exact .NET browser/native named cases; the real CLI recorder produced the execution receipt binding .NET 10… (2) The browser test opens Preview, selects dotnet, observes authenticated dotnet exec and container inspection, hashes open/download PDF responses, and requires t… (3) Missing and altered launchers/installations, mismatched runtime, unsupported repeat/renderBatch/merge/file-backed output, previous-publication preservation, an… (4) The release proof fingerprint and receipt/gate tests reject missing/mismatched evidence; hosted workflow recipe executes the JUnit and recorder, while 31/0/224… — Independently verified the exact owned checkout and first-parent merge 0235b2786; proof source 513eef32 is the delivered commit. The 513..merge comparison leaves the declared S1 product paths unchanged; later merge changes outside the slice are unrelated SDK/mobile work. No implementation edits or publication action was performed.

## acceptance

- With `YAMPDF_SDK_EXECUTION_PROOF=package`, `YAMPDF_SDK_EXECUTION_TEST_PLAN="$PLAN"` and `YAMPDF_PREVIEW_SDK_TEST_MANIFEST="$MANIFEST"` from the exact candidate, `bun test --reporter=junit --reporter-outfile="$JUNIT" apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/browser.spec.ts --bail` passes. Feed the actual JUnit to `bun tools/scripts/package/preview-sdk-proof.script.ts --output "$PROOF_DIR" --record-junit "$JUNIT"`. The recorder requires executed, named .NET cases and associated receipts and rejects fixtures with absent or skipped cases. A distinct one-page render fixture from the installed NuGet SDK matches the core's page count, boxes and page raster on Linux x64 with .NET 10. The receipt records the measured runtime and the SDK, launcher, worker, engine, job and PDF identities.
- The packaged browser case selects `.NET` and commits the rendered PDF. Observe `sdkExecution=dotnet` and independently correlate the authenticated container `dotnet exec` invocation to the same job. A native control renders the same job successfully even when the SDK-only negative cases must reject. Summary shows the actual execution and the open and download responses have the committed PDF hash. Changing only the example or export language does not dispatch a new final render. Existing packaged SDK execution cases remain green.
- Run `bun test apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/projection-boundary.spec.ts --bail`. Missing installation, an altered staged SDK or launcher, a mismatched runtime, and `repeat`, `renderBatch`, `merge` and file-backed output each fail closed. The final session remains on the previous publication and a .NET identifier cannot authorize a C# projection. The fixture verifies the package from the candidate and measures the runtime inside the pinned toolbox.
- The existing release proof carries the NuGet archive and additional execution inputs in its fingerprint and rejects missing or mismatched evidence. Run `bun test tools/scripts/package/preview-sdk-proof-gate.spec.ts tools/scripts/package/preview-sdk-proof-receipt.spec.ts apps/preview/tests/projection-boundary.spec.ts --bail`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:46:44.566Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-07862b14-all/work"}
