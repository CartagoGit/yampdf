---
id: v-fae9c55c
title: "Reuse the exact certified worker for packaged Preview PHP and .NET smokes"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T06:06:57.412Z
---

# v-fae9c55c — Reuse the exact certified worker for packaged Preview PHP and .NET smokes

## goal

Remove one duplicate offline Rust worker build from prepare-and-install for packaged Preview when the exact current certified worker is already attached.

## why

In npm release run 52453410168, packaged Preview job 162272609293 compiles yampdf-worker for about 73 seconds in the Docker clone immediately before the Composer installed smoke. The later .NET consumer reuses that compilation. An exact Linux x64 glibc worker is already attached to the same release. The separate host build provides the FFI library and local default worker for Preview and must remain.

## non-goals

- Changing managed worker selection for end users, reusing projected historical workers for private Composer or NuGet smokes, moving or removing Preview tests, changing registry package contents or publishing any registry package for the experiment.

## slices

- global_gate: none

### S1 — Supply the already attached exact worker to the same packaged Preview consumer smokes
- **Status**: review
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/package/npm-worker-input.service.ts`
- **Gate**: type
- **Decisions**: Opt in only for packaged Preview Composer and .NET within the existing offline container and only with the original same-commit release bundle already admitted. Reuse the checked worker manifest/build receipts and per-file verifier from the existing Python candidate path, validating current tag, commit, Core and the exact native target. Stage the verified worker under an exclusive private candidate scratch path with mode 0700 and recheck its size and SHA-256 before invocation. A projected retained worker or historical non-eligible mode still uses the cold compiler route. Refuse an invalid opt-in rather than quietly compiling. Keep the existing offline merge/inspection and .NET runtime checks and expose which already-verified worker was injected in the proof. A live local proof using attached v0.58.0 assets at f3a0a02101228b2ad680f090533d1666b640731b staged the downloaded 0644 Linux x64 glibc worker at 0700, verified SHA-256 2f91595b3ee4fa2af6595cde2b52adc0d39997b238cb92ab28dd32fa7218ea70 and 6475944 bytes, and inspected a one-page PDF with the staged executable. Evidence is retained in .cache/yampdf/checkpoints/release-0.58.0/preview-private-exact-worker-live.json. Hosted Composer, .NET and browser proof, archive-member parity and timing remain pending an eligible certified rehearsal.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Check exact receipt acceptance, wrong tag/commit/Core, retained projection, altered binary and unchanged cold path."
  - "Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate and confirm no forced registry package changes. In the next eligible read-only packaged Preview rehearsal, prove identical archive members and offline Composer and all current .NET target renders, preserve the Browser Preview proof, and use `gh run view` to compare with the 73-second duplicate Rust compile in job 162272609293."
- shipped-in: `12e9eff133bd`
- ledger: {"activeMs":626881,"agent":"gpt-6.2-sol","at":"2026-12-29T06:20:46.881Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-fae9c55c-S1/reuse-the-exact-certified-worker-for-packaged","wallMs":626881}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/registry-candidate.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts @82a85a0

## acceptance

- Run `bun test tools/scripts/package/registry-candidate.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Check exact receipt acceptance, wrong tag/commit/Core, retained projection, altered binary and unchanged cold path.
- Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate and confirm no forced registry package changes. In the next eligible read-only packaged Preview rehearsal, prove identical archive members and offline Composer and all current .NET target renders, preserve the Browser Preview proof, and use `gh run view` to compare with the 73-second duplicate Rust compile in job 162272609293.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T06:07:05.697Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-fae9c55c-all/work"}
