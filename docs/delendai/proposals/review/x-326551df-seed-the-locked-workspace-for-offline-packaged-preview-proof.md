---
id: x-326551df
title: "Seed the locked workspace for offline packaged Preview proof"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:06:48.225Z
---

# x-326551df — Seed the locked workspace for offline packaged Preview proof

## goal

Make the read-only packaged Preview gate install exact Bun dependencies in the certified source tree used by the offline release proof.

## why

Run 52410284635 installed Bun dependencies in the workflow checkout but mounted a separate clean certified release checkout into /work. Its same-run npm artifact branch skipped the npm helper's install, so offline receipt verification stopped while importing TypeScript and blocked the npm publisher.

## non-goals

- Changing verification, promotion, publishing authority, SDK requirements, or starting another hosted release attempt.

## slices

- global_gate: none

### S1 — Install the certified workspace once on each Preview preparation path
- **Status**: review
- **DependsOn**: [v-ea4345ad]
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing online dependency seed to install the frozen Bun workspace from the mounted source directory only when the release's npm helper did not install it already. Verify tracked source still matches the certified commit. Retain the same offline TypeScript receipt and SDK proof, worker mounts and browser gates.
- acceptance:
  - "Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` with the real Bash workflow block. Require the exact-receipt path to install before offline verification, the historical path to reuse the existing install, and a dirty seed to stop before the offline worker container runs."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate` and `git diff --check`. Reuse the prior exact certified source compatibility check with the same toolbox and frozen lockfile."
- shipped-in: `6586df4e0c83`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @3f2910c
- ledger: {"activeMs":140000,"agent":"gpt-6.2-sol","at":"2026-12-29T00:11:10.150Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-326551df-S1/locked-preview-sdk-proof-workspace","wallMs":140000}

## acceptance

- Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` with the real Bash workflow block. Require the exact-receipt path to install before offline verification, the historical path to reuse the existing install, and a dirty seed to stop before the offline worker container runs.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate` and `git diff --check`. Reuse the prior exact certified source compatibility check with the same toolbox and frozen lockfile.
