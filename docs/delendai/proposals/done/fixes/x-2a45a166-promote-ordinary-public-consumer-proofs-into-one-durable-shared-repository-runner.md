---
id: x-2a45a166
title: "Promote ordinary public consumer proofs into one durable shared repository runner"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T18:56:03.095Z
shipped-in:
  - "44fd7a5f77412cc8bbcd3d0bb3f7622a9db6893b"
---

# x-2a45a166 — Promote ordinary public consumer proofs into one durable shared repository runner

## goal

Move the proven ordinary public npm/PHP installation and default-render evidence producer into tracked tooling with one source of truth, reusable read-only metadata handling, safe explicit CLI execution and narrow no-install tests.

## why

The proven checkpoint producer must become durable tracked tooling. x-4e6e56f2 has now landed the shared Composer p2 reader and current publication provenance; reuse it and the exact/default public receipt validator instead of reimplementing metadata or touching old proofs.

## non-goals

- No live package installation, browser/worker download, DELETE or registry mutation during authoring/tests; no canonical delivery during the current release.
- No rewriting actual baseline0.15.1 failed proof or any current/future urgent release receipts; do not edit the active checkpoint runner.
- No explicit engine/worker override, opt-in managed policy, warmed cold cache, local package/VCS/path registry substitute, or inspect-only result as public default proof.
- No new image, host install, live registry install/download during tests, production worker pin/version change, or canonical delivery before the parent grants its slot.

## slices

- global_gate: none

### S1 — Add tracked public consumer CLI with durable validated receipts and no-install tests
- **Status**: done
- **Files**: `new:tools/scripts/package/public-consumer-proof.script.ts`, `new:tools/scripts/package/public-consumer-proof.spec.ts`, `tools/scripts/package/public-consumer-receipt.service.ts`, `docs/distribution.md`, `tools/scripts/release/engine/record-packagist.script.ts`, `tools/scripts/release/engine/tests/record-packagist.spec.ts`
- **Gate**: type
- **Decisions**: Prerequisites x71 and x4e are canonical: import existing composer-metadata.service.ts and public-consumer-receipt.service.ts; do not recreate or modify shared p2 extraction. Adapt the exact reviewed checkpoint runner into import-safe functions plus import.meta.main CLI; never modify/delete the checkpoint or old outputs. Preserve ordinary npm install yampdf (default latest, not exact pinned install) and PHP exact ordinary Composer constraint before cleanup, with a separate unqualified PHP mode only after cleanup. Expected version/commit identify the assertion, not a local package source. Validate malformed/ambiguous flags, version/commit/tag identity and output destination before network/process work. --help and dry-run plan are inert; only explicit --live permits registry installation/runtime downloads. Use existing runPhpProofToolbox and createRepositoryFixture for one cumulative image, private HOME/XDG/TMPDIR and deterministic owned cleanup. No host dependency/cache mounts, forwarded credentials, explicit worker/browser paths, enginePolicy override or source checkout fallback. Public metadata GETs are bounded and anonymous; replace ambient gh auth reads with bounded anonymous official release metadata while preserving worker-assets.json asset digest/size and actual official per-target worker archive identity verification. Verify local annotated tags/main ancestry, fresh canonical Composer p2 and actual Composer installed source/dist lock, npm current latest/public integrity/installed lock and exact SDK worker source. Import/install remain inert before any PDF call. Cold default render must produce physical one-page A5 PDF with qpdf/pdfinfo/text sentinel, correct binding/core version and zero descendants. Verify downloaded worker SHA/bytes against official published manifest and archive digest, and actual browser executable/activation record against the exact adopted source toolchain pin. Physically disconnect the warm container network and force YAMPDF_OFFLINE=1; render again and verify unchanged activation. Cleanup scratch/containers/processes before completing receipt. Failures emit failed evidence, never passed or qualification. Version the durable output envelope, include producer protocol/source identity and measured timestamps plus complete current receipt fields; adapt the shared validator deliberately to support known archived unversioned runner output as a named legacy protocol without weakening passed/default/public/source requirements. Preserve actual existing receipts unchanged; do not infer missing proof fields. New outputs must be new owner-controlled regular paths under ignored evidence/checkpoint roots, refuse symlink traversal/overwrite and never write tracked source/old receipt files. A new successful attempt gets a separate output. Mockable HTTP/toolbox boundaries let tests assert command/env and receipt validation without any live installation or download. No real producer execution until separately authorized post-release verification. Once the tracked runner is qualified, documentation invokes only that canonical runner; the checkpoint source remains a frozen historical artifact rather than a second maintained implementation. Preserve atomic multi-tag tagging. After qualified-alias release record and normal develop rehydration push, verify fresh p2 indexing through the existing push hook; manual hook redelivery/update is only a fallback for observed delay. Coordinate operational documentation with existing held f-5bbe2d85 instead of duplicating its publisher-guide changes. Recorder keeps the actual validated producer protocol instead of relabelling new durable receipts as checkpoint legacy. Existing archived unversioned receipts remain a named legacy protocol with unchanged validation.
- acceptance:
  - "Run `bun test tools/scripts/package/public-consumer-proof.spec.ts --bail`; prove import, --help, malformed flags and default plan launch no network/Docker/process/installation, and use only injected fake HTTP/toolbox for live-path unit fixtures."
  - "Run `bun test tools/scripts/package/public-consumer-proof.spec.ts tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; cover public source/lock/integrity mismatch, stale/failed/local-candidate receipt rejection, cold/warm A5/text/qpdf/process evidence, official manifest/browser digest mismatch, cleanup failure and safe new output. Synthetic host GH_TOKEN/NPM_TOKEN/COMPOSER_AUTH/PACKAGIST values must never reach consumer env, headers, errors, receipts or output. No real DELETE, public install or runtime download in these tests."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`; confirm current checkpoint script and actual baseline outputs are byte-identical to their pre-work hashes. Document exact new CLI and supported receipt migration without changing release/registry state."
- shipped-in: `36acd9d54167`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: deepseek-v4.1-flash-free
- review-log: approved by deepseek-v4.1-flash-free — verified at 44fd7a5f7741, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 3/3: (1) Ran bun test tools/scripts/package/public-consumer-proof.spec.ts --bail in review worktree: 5 pass, 0 fail, 182 expect; inert-plan test uses a throwing Proxy s… (2) Ran the combined spec with retire-packagist-versions.spec.ts --bail: 15 pass, 0 fail; injected fake HTTP/toolbox fixtures cover tag/lock/official-worker/offici… (3) bun run typecheck exit 0; bun run validate PASS exit 0; git diff --check exit 0. Merge 44fd7a5f7 touches no checkpoint runner or baseline outputs (frozen); doc… — Delivered merge 44fd7a5f7 (branch tip 36acd9d54167) adds the tracked inert-by-default public consumer runner importing existing composer-metadata/public-consumer-receipt services, preserves legacy public-consumer-checkpoint-v1, and keeps the checkpoint producer frozen. All three acceptance commands ran green in the review worktree; --live paths are excluded by the proposal non-goals.

## acceptance

- Run `bun test tools/scripts/package/public-consumer-proof.spec.ts --bail`; prove import, --help, malformed flags and default plan launch no network/Docker/process/installation, and use only injected fake HTTP/toolbox for live-path unit fixtures.
- Run `bun test tools/scripts/package/public-consumer-proof.spec.ts tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts --bail`; cover public source/lock/integrity mismatch, stale/failed/local-candidate receipt rejection, cold/warm A5/text/qpdf/process evidence, official manifest/browser digest mismatch, cleanup failure and safe new output. Synthetic host GH_TOKEN/NPM_TOKEN/COMPOSER_AUTH/PACKAGIST values must never reach consumer env, headers, errors, receipts or output. No real DELETE, public install or runtime download in these tests.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`; confirm current checkpoint script and actual baseline outputs are byte-identical to their pre-work hashes. Document exact new CLI and supported receipt migration without changing release/registry state.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1264455,"agent":"gpt-6.1-sol","at":"2026-12-20T18:56:14.314Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-2a45a166-all-G9/durable-public-consumer-proof","wallMs":1264455}
