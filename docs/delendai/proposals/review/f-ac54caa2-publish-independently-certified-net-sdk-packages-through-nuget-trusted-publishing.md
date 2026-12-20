---
id: f-ac54caa2
title: "Publish independently certified .NET SDK packages through NuGet trusted publishing"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:20:21.852Z
---

# f-ac54caa2 — Publish independently certified .NET SDK packages through NuGet trusted publishing

## goal

Enable owner-authorized unattended NuGet publication from the exact independently versioned .NET component, and record an ordinary actual public consumer proof with immutable archive and repository signature evidence.

## why

The owner configured the NuGet trusted publisher for CartagoGit/yampdf, publish-nuget.yml, publish-nuget, package YamPdf, and authorized its certified public release. The latest released 0.2.8 component precedes the managed default worker source; its old tag must not be published as though it includes the new adoption. The held managed source 94c1aef75546fffa950dbb00fe334e96af1534ee has a real private package receipt at .cache/yampdf/checkpoints/release-0.39.0/dotnet-managed-acl-proof/receipt.json, including archive 48e8936d4fc0837bd46932b466a7b09151e8de2f0cf192c1a6b084352228e0af, actual .NET 10.0.405 cold and disconnected warm render, inspect/merge/save, unsafe cache refusal, and cleanup. Publish only the mechanically selected next certified component version containing managed adoption and exact installed candidate proof, never the private proof's version or archive by assumption.

## non-goals

- No public NuGet upload, OIDC exchange, registry credentials access, production deployment or canonical delivery while this proposal is held.
- No independently chosen component version, repackaging the candidate after certification, publisher outside canonical repository/main/environment, or manual approval on every release.
- No new repository, alternate engine, separate Docker toolbox, long-lived API key, or unsupported all-runtime/platform claim.

## slices

- global_gate: none

### S1 — Admit and qualify exact candidate before owner-authorized OIDC publication
- **Status**: review
- **DependsOn**: [f-76cccec8, f-9b40ec09]
- **Files**: `releases/distribution.json`, `releases/components.json`, `releases/compatibility.json`, `docs/delendai/PROJECT-POLICY.md`, `.github/workflows/publish-nuget.yml`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/package/nuget-publication.script.ts`, `new:tools/scripts/package/nuget-publication.service.ts`, `new:tools/scripts/package/nuget-publication.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse planRegistryPublication, verifyRegistryReceipt, registry-candidate workflow and verifyRegistryWorkflowSource to bind exact historical dotnet component tag, original promotion/certification, independently certified publisher main source, and immutable candidate artifact SHA. Verify the certified component includes embedded admitted worker manifest and managed default proof entry point; no legacy explicit-only version. Qualify the exact candidate from the historical source in an isolated private NuGet feed, actual install/cold and physically disconnected warm PDF render, inspect, merge, save, package/manifest/worker/engine record and cleanup. Only the canonical protected publish-nuget job has id-token:write, and only after qualification and owner catalog gate. Read anonymous NuGet flat-container exact version before auth; matching existing content is idempotent and conflicting package aborts. Use official NuGet/login@8d196754b4036150537f80ac539e15c2f1028841 (v1.2.0) with configured NUGET_USER and short-lived key injected into dotnet nuget push via environment where supported; no credentials in logs, command arguments, fixtures or artifact receipts. No --skip-duplicate blind success. The registry repository-signs uploads, so compare every uncompressed package member and metadata with the original candidate excluding only its required .signature.p7s, reject duplicate, ambiguous, traversal, extra or missing paths, validate NuGet repository signature using dotnet nuget verify and trusted NuGet.org source, preserve distinct original/public digests. Verify actual official protocol using https://learn.microsoft.com/en-us/nuget/nuget-org/trusted-publishing, https://learn.microsoft.com/en-us/nuget/reference/signed-packages-reference and https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-nuget-verify; the existing one toolbox SDK is 10.0.405. Bind retry to terminal success/failure plus anonymous public content witness, never blindly overwrite.
- acceptance:
  - "Run `bun test tools/scripts/package/nuget-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/registry-publication-plan.spec.ts` with synthetic immutable ZIP, conflicting, repository-signature, path safety, missing managed source, credential ordering and retry cases. No real secret or upload."
  - "Require exact certified candidate private installed proof by `bun tools/scripts/package/dotnet-default-proof.script.ts` and confirm hash of the package before requesting OIDC identity; workflow qualification has read-only rights and no publish environment."
  - "Run `bun run typecheck` and `bun run validate` with exact main-policy audit. Only certified main guarded workflow may negotiate and apply write, with separate no-credentials consumer proof."
- ledger: {"activeMs":645576,"agent":"gpt-6.2-sol","at":"2026-12-20T23:24:06.576Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ac54caa2-S1/nuget-exact-trusted-publisher","wallMs":645576}
- shipped-in: `c6dd5528a0c5`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/nuget-publication.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts,tools/scripts/package/registry-publication-plan.spec.ts @b9decc4

### S2 — Record real public NuGet installation evidence and mechanically dispatch certified releases
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `new:tools/scripts/release/engine/record-nuget.script.ts`, `new:tools/scripts/release/engine/tests/record-nuget.spec.ts`, `releases/state.json`, `libs/package-downloads/downloads.registry.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Reuse generic dispatchRegistryRelease and exact same-run registry-workflow-artifact service. Release finish dispatches only the current independent certified .NET component requiring publication with exact prior original promotion, current certified main authority, dedup active/success and retry terminal failures. Require exact public NuGet restore from the sole official service index in a fresh external consumer; compare installed nupkg digest with observed signed public bytes and exact candidate content, embedded manifest, worker and engine digests. Exercise first PDF-only operation before browser, cold render A5, text/qpdf, inspect/merge/save, warm physically disconnected, failure/corruption/cache security and cleanup; retain current Linux x64 and required supported runtime/platform lanes, do not claim unrun hosts. Upload proof bound to exact same-run attempt/source/qualification and signed package/archive digests. Verify exact successful workflow current main and public anonymous observation again before monotonic receipt; preserve prior registry receipts and qualifications, no synthetic public data. Share canonical registry state and public package link in downloads/docs through verified-nuget-publication receipt only.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-nuget.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts apps/docs/tests/distribution.spec.ts` with exact source/artifacts/run mismatch, altered public package, historical receipt preservation and idempotent retry fixtures."
  - "Run `bun tools/scripts/package/dotnet-default-proof.script.ts` for an ordinary true public NuGet consumer only after the certified owner-authorized upload succeeds. Require actual installed package and both cold and offline warm render/inspect/merge/save with cleanup, record archive and signature evidence without secrets."
  - "Run `bun run validate` and `bun run typecheck` and check `git diff --check`; recorded receipt feeds canonical CLI/dashboard real public version, URL and proof."
- ledger: {"activeMs":222112,"agent":"gpt-6.2-sol","at":"2026-12-20T23:25:36.112Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ac54caa2-S2/nuget-public-receipt-dispatch","wallMs":222112}
- shipped-in: `d1fe69fbc8db`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-nuget.spec.ts,tools/scripts/release/engine/tests/release_gates.spec.ts,apps/docs/tests/distribution.spec.ts @f9b2465

## acceptance

- Run `bun test tools/scripts/package/nuget-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/registry-publication-plan.spec.ts` with synthetic immutable ZIP, conflicting, repository-signature, path safety, missing managed source, credential ordering and retry cases. No real secret or upload.
- Require exact certified candidate private installed proof by `bun tools/scripts/package/dotnet-default-proof.script.ts` and confirm hash of the package before requesting OIDC identity; workflow qualification has read-only rights and no publish environment.
- Run `bun run typecheck` and `bun run validate` with exact main-policy audit. Only certified main guarded workflow may negotiate and apply write, with separate no-credentials consumer proof.
- Run `bun test tools/scripts/release/engine/tests/record-nuget.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts apps/docs/tests/distribution.spec.ts` with exact source/artifacts/run mismatch, altered public package, historical receipt preservation and idempotent retry fixtures.
- Run `bun tools/scripts/package/dotnet-default-proof.script.ts` for an ordinary true public NuGet consumer only after the certified owner-authorized upload succeeds. Require actual installed package and both cold and offline warm render/inspect/merge/save with cleanup, record archive and signature evidence without secrets.
- Run `bun run validate` and `bun run typecheck` and check `git diff --check`; recorded receipt feeds canonical CLI/dashboard real public version, URL and proof.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T22:20:32.601Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-ac54caa2-all-G3/nuget-trusted-publisher"}
