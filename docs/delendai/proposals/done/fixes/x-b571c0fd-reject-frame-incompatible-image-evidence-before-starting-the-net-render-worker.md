---
id: x-b571c0fd
title: "Reject frame-incompatible image evidence before starting the .NET render worker"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T03:37:46.946Z
shipped-in:
  - "0029701f4518"
---

# x-b571c0fd — Reject frame-incompatible image evidence before starting the .NET render worker

## goal

Keep the direct .NET PDF-only RenderAsync contract consistent with the worker result it can consume.

## why

On develop a2ad391e62d85277ab8fafa2b903e8e7abbb700e, .NET 8.0.423 and the pinned real worker rendered 8731 PDF bytes with the field absent or false. With includeImageEvidence=true the worker emitted the same-sized PDF and 160 JSON bytes, and the direct SDK reported IO_ERROR/render because it accepts a single frame.

## non-goals

- Add a new typed image-evidence SDK method or change the worker protocol and Preview raw-worker image evidence.
- Change the public .NET method signature, response types, supported target frameworks, release metadata or package versions.

## slices

- global_gate: none

### S1 — Validate image-evidence opt-in at the .NET PDF-only entry point
- **Status**: done
- **Files**: `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`
- **Gate**: type
- **Decisions**: Reject JSON boolean true with YamPdfException INVALID_INPUT/render before serialization and process launch. Preserve cancellation precedence, caller JsonObject ownership, absent and false options, and the worker's typed diagnostic for non-boolean values. Use the existing consumer smoke and a local recording worker for the pre-launch check. Keep ParseFrame exact and use the pinned real worker for ordinary render controls.
- acceptance:
  - "Run `dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj --no-restore` into a scratch feed and restore the existing consumer with `dotnet restore product/yampdf/bindings/dotnet/smoke/Consumer.csproj --source "$YAMPDF_TEST_FEED" -p:YamPdfReleaseVersion="$YAMPDF_TEST_VERSION"`."
  - "Run `dotnet run --no-restore --project product/yampdf/bindings/dotnet/smoke/Consumer.csproj -p:YamPdfReleaseVersion="$YAMPDF_TEST_VERSION"` with the verified offline worker to cover absent and false evidence, preserved inputs and malformed fields. With an explicit marker worker, true returns INVALID_INPUT/render before process launch and pre-cancellation retains precedence."
  - "Run `bun run validate` and verify the existing public API snapshot is unchanged."
- ledger: {"activeMs":335517,"agent":"gpt-6-luna","at":"2026-12-16T03:47:15.517Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-b571c0fd-S1/reject-frame-incompatible-image-evidence-before","wallMs":335517}
- shipped-in: `0029701f4518`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 0029701f4518, validate exit 0 and tests 2/3 claimed, no recorded run cited; acceptance 3/3: (1) owner retained installed-SDK smoke evidence covers pack/consumer install and 8/10/11 focused controls; local replay reached pack but restore is blocked by host… (2) owner evidence covers absent/false/malformed/preserved fields and true image evidence rejected before worker launch with cancellation precedence (3) bun run validate passed and declared public API snapshot remained unchanged — Genuine Luna review on exact delivery 72050aae5cd1e95457a3e42297e85c3f54153584; local environment limitation is reported, not hidden. Owner proof is distinct from this replay.

## acceptance

- Run `dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj --no-restore` into a scratch feed and restore the existing consumer with `dotnet restore product/yampdf/bindings/dotnet/smoke/Consumer.csproj --source "$YAMPDF_TEST_FEED" -p:YamPdfReleaseVersion="$YAMPDF_TEST_VERSION"`.
- Run `dotnet run --no-restore --project product/yampdf/bindings/dotnet/smoke/Consumer.csproj -p:YamPdfReleaseVersion="$YAMPDF_TEST_VERSION"` with the verified offline worker to cover absent and false evidence, preserved inputs and malformed fields. With an explicit marker worker, true returns INVALID_INPUT/render before process launch and pre-cancellation retains precedence.
- Run `bun run validate` and verify the existing public API snapshot is unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T03:37:52.937Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b571c0fd-all/work"}
