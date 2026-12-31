---
id: x-47a26afe
title: "Persist exact NuGet submission evidence and tolerate registry indexing delay"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:45:23.809Z
shipped-in:
  - "1f9d3bc720e09b7819e3e71c6c788d8854f1c1df"
---

# x-47a26afe — Persist exact NuGet submission evidence and tolerate registry indexing delay

## goal

Separate immutable trusted submission outcome from public repository indexing, preserving a durable exact receipt for safe observation recovery without rebuilding or pushing again.

## why

NuGet 0.2.9 trusted upload succeeded in run 50699919096 attempt 1, but provider indexing exceeded the original 120-second visibility budget. The gallery showed pending indexing before exact signed package appeared, and recovery required original candidate/private proof. Microsoft documents typical indexing under 15 minutes, potentially up to one hour. Current upload catch also discards all sanitized error classifications.

## non-goals

- No direct registry writes, duplicate upload implementation, changed credential transport, publication of a new version, weaker exact public proof or assumption that a nonzero upload exit means it never submitted.

## slices

- global_gate: none

### S1 — Journal trusted submission before observation and bound provider-aware polling
- **Status**: done
- **DependsOn**: [x-5166f8cf]
- **Files**: `.github/workflows/publish-nuget.yml`, `tools/scripts/package/nuget-publication.script.ts`, `tools/scripts/package/nuget-publication.service.ts`, `tools/scripts/package/nuget-publication.spec.ts`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/release/engine/record-nuget.script.ts`, `tools/scripts/release/engine/tests/record-nuget.spec.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Keep the existing OIDC upload path and stdin-only secret. Persist a bounded prepared/accepted/uncertain/rejected/already-public submission receipt binding the original archive, private proof, exact workflow/promotion/run/attempt before and immediately after attempted upload. Never include credentials or raw subprocess output. Classify only allowlisted HTTP status, timeout and unknown diagnostics. Upload this receipt for the same attempt, including polling failures. Preserve the existing five-minute visibility poll and recover the original immutable upload read-only if indexing takes longer. A definitive rejection receives one exact public re-observation and fails safely without another write. Require same-run receipt for new workflow historical recovery when its source uses the submission artifact. Protect automatic dispatch against a prior possible submission while retaining historical read-only recovery for older workflow sources. No new uploader.
- acceptance:
  - "Run `bun test tools/scripts/package/nuget-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/release/engine/tests/record-nuget.spec.ts` with accepted/uncertain/rejected/pending/existing paths, durable journal ordering, exact receipt mutation and bounded polling without wall-clock delay."
  - "Run `bun run typecheck`, `bun run validate`, `bun tools/scripts/ci/workflows.script.ts` and `git diff --check`; retain read-only normal admission and secret-free diagnostics. No live publication during implementation."
- shipped-in: `1f9d3bc720e0`
- ledger: {"activeMs":687029,"agent":"gpt-6.2-sol","at":"2026-12-28T22:17:45.029Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-47a26afe-S1/persist-exact-nuget-submission-evidence-and","wallMs":687029}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/package/nuget-publication.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts,tools/scripts/release/engine/tests/record-nuget.spec.ts @c363a0d
- review-log: approved by gpt-6.3-astra — verified at 1f9d3bc720e0, validate exit 0 and tests 117/117 claimed, no recorded run cited; acceptance 2/2: (1) 117 tests passed, including NuGet durable journals before polling, rejection, uncertain and pending states, verified existing package, exact receipt mutation a… (2) Typecheck, validate, workflow audit and diff check passed. Inspected read-only admission and recovery path. Only mocked registry tests executed. — Reviewed the shipped change and current CI workflow. Ran the Maven diagnostic, NuGet publication, record-nuget, crates publication and registry workflows suites. 117 passed, zero skipped. No public mutations.

## acceptance

- Run `bun test tools/scripts/package/nuget-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/release/engine/tests/record-nuget.spec.ts` with accepted/uncertain/rejected/pending/existing paths, durable journal ordering, exact receipt mutation and bounded polling without wall-clock delay.
- Run `bun run typecheck`, `bun run validate`, `bun tools/scripts/ci/workflows.script.ts` and `git diff --check`; retain read-only normal admission and secret-free diagnostics. No live publication during implementation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-21T00:45:29.496Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-47a26afe-all/nuget-durable-indexing"}
