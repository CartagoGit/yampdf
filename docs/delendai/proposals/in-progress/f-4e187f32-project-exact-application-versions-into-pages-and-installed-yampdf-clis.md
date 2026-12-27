---
id: f-4e187f32
title: "Project exact application versions into Pages and installed YamPdf CLIs"
kind: feat
status: in-progress
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T19:59:02.812Z
---

# f-4e187f32 — Project exact application versions into Pages and installed YamPdf CLIs

## goal

Expose which YamPdf applications and versions are actually present in each distribution, with exact project release and source identity.

## why

A component tag records a released source version. GitHub Pages serves a separate certified deployment artifact and the registry CLIs have different layouts. Current users cannot see whether a recorded application version is actually deployed or included.

## non-goals

- No production deployment or registry publication in this proposal.
- Do not expose an application as installed, hosted or callable without artifact evidence. Do not copy version numbers by hand.

## slices

- global_gate: none

### S1 — Build an exact web deployment manifest from the release ledger and site routes
- **Status**: pending
- **Files**: `new:apps/docs/src/data/app-versions.service.ts`, `apps/docs/src/server/build.script.ts`, `new:apps/docs/tests/app-versions.spec.ts`, `.github/actions/build-docs/action.yml`, `.github/workflows/pages.yml`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/styles/base.scss`
- **Gate**: none
- **Decisions**: Generate a deterministic manifest in the actual static artifact. Include the project version, build revision, served application routes, and standalone or inherited source versions as supported by release metadata. Distinguish the hosted Playground from the local CLI-powered Preview. Pages must check the manifest against its tagged source before upload.
- acceptance:
  - "Run `bun test apps/docs/tests/app-versions.spec.ts` for exact and stale revisions, independent app versions, local-only Preview, and missing routes."
  - "Run `bun run docs:build` and confirm the emitted manifest only describes built routes and records their exact versions and build revision."
  - "Run `bun test apps/docs/tests/` to confirm EN and ES render project/app versions using the app shell and keep theme/locale handoff. Run `bun run validate`."
- criterion-evidence: 1 pass apps/docs/tests/app-versions.spec.ts @a68c9f4
- shipped-in: `cd3db5b41be0`
- ledger: {"activeMs":98927,"agent":"gpt-6.2-sol","at":"2026-12-27T20:04:50.927Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4e187f32-S1/project-exact-application-versions-into-pages","wallMs":98927}

### S2 — Expose the installed application manifest through each actual CLI entry point
- **Status**: pending
- **Files**: `releases/components.json`, `tools/scripts/package/build-package.script.ts`, `apps/runner/src/yampdf.script.ts`, `product/yampdf/core/src/bin/yampdf/main.rs`
- **Gate**: none
- **Decisions**: Inspect each official package entry point and reuse the distribution serialization for all real CLIs, including any binding that gains its own CLI. Keep language-specific commands and native use. Scope additional distribution files to measured follow-up slices if needed.
- acceptance:
  - "Run `bun run package -- --native-sdk` and relevant already certified registry candidate builds. Compare packaged CLI version output against the exact artifact contents and native core versions in clean consumer environments."
  - "Run `bun test apps/runner/tests/` and `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --bin yampdf` to verify unsupported apps are absent or explicitly unavailable; adjacent independent releases do not falsify installed app versions."

## acceptance

- Run `bun test apps/docs/tests/app-versions.spec.ts` for exact and stale revisions, independent app versions, local-only Preview, and missing routes.
- Run `bun run docs:build` and confirm the emitted manifest only describes built routes and records their exact versions and build revision.
- Run `bun test apps/docs/tests/` to confirm EN and ES render project/app versions using the app shell and keep theme/locale handoff. Run `bun run validate`.
- Run `bun run package -- --native-sdk` and relevant already certified registry candidate builds. Compare packaged CLI version output against the exact artifact contents and native core versions in clean consumer environments.
- Run `bun test apps/runner/tests/` and `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --bin yampdf` to verify unsupported apps are absent or explicitly unavailable; adjacent independent releases do not falsify installed app versions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:59:09.097Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-4e187f32-all/work"}
