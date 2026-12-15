---
id: x-d498172e
title: "Keep local .NET SDK package outputs out of YamPdf work refs"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:27:05.642Z
shipped-in:
  - "5b4f0e360586"
---

# x-d498172e — Keep local .NET SDK package outputs out of YamPdf work refs

## goal

Keep generated .NET SDK and smoke build output out of source control and DelendAI source work refs.

## why

YamPdf work status found refs/stranded/unattributed/1657235d10f0 with 23 additions. Verified all paths were generated bin or obj outputs from the .NET package smoke and no source edits. git check-ignore did not match the .NET SDK package, compiled assembly or NuGet asset files. Prevent local build and pack from creating another source-work snapshot.

## non-goals

- Changing .NET package contents, compiler output locations, or versioning.
- Ignoring source paths elsewhere that happen to be named bin or obj.

## slices

- global_gate: none

### S1 — Ignore generated bin and obj paths only beneath the .NET binding
- **Status**: done
- **Files**: `.gitignore`
- **Gate**: type
- **Decisions**: Add root-anchored ignore rules beneath the .NET binding, covering SDK and smoke outputs. Keep the existing generic Cargo, TypeScript and Python rules unchanged. Use Git as the source of truth for ignored generated paths.
- acceptance:
  - "`git check-ignore product/yampdf/bindings/dotnet/src/bin/Release/YamPdf.dll product/yampdf/bindings/dotnet/src/obj/project.assets.json product/yampdf/bindings/dotnet/smoke/bin/Release/net8.0/Consumer.dll` matches only generated .NET binding paths."
  - "`bun run validate` passes and `git ls-files product/yampdf/bindings/dotnet` contains no generated bin or obj files."
- shipped-in: `5b4f0e360586`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 5b4f0e360586, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the g84 review worktree at the tree containing delivery 5b4f0e360586 (ancestor of HEAD): exit 0 and the output listed exactly the th… (2) Both ran exactly as declared: bun run validate exit 0 ('validate: PASS'), and git ls-files product/yampdf/bindings/dotnet contains zero bin/ or obj/ entries (g… — Delivery 5b4f0e360586 verified: .gitignore now covers the .NET binding build outputs (src/bin, src/obj, smoke/bin) so local dotnet builds never enter work refs; no generated files are tracked. Both acceptance checks and validate first-attempt green. No defects.

## acceptance

- `git check-ignore product/yampdf/bindings/dotnet/src/bin/Release/YamPdf.dll product/yampdf/bindings/dotnet/src/obj/project.assets.json product/yampdf/bindings/dotnet/smoke/bin/Release/net8.0/Consumer.dll` matches only generated .NET binding paths.
- `bun run validate` passes and `git ls-files product/yampdf/bindings/dotnet` contains no generated bin or obj files.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1195058,"agent":"gpt-6-luna","at":"2026-12-14T15:27:11.543Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-d498172e-all-G2/dotnet-build-output-ignore","wallMs":3037058}
