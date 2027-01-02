---
id: x-998b52df
title: "Refresh benchmarks only after successful producer workflows"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:05:13.379Z
shipped-in:
  - "150c00f2db0145860ba2841c5f7bfeb970739e41"
---

# x-998b52df — Refresh benchmarks only after successful producer workflows

## goal

Avoid starting the expensive cumulative benchmark toolbox on failed, cancelled or noncanonical producer workflow runs.

## why

The benchmark workflow listens for any completed npm, worker or registry candidate workflow. The failed historical PyPI and npm proof paths produce no new admitted comparison artifacts. Starting a cold toolbox after those failures provides no new verified comparison.

## non-goals

- Reducing the benchmark corpus, suppressing scheduled or manually requested refreshes, or changing the certification and package release jobs.

## slices

- global_gate: none

### S1 — Skip producer runs without benchmark inputs and gate downstream Docs on the exact artifact
- **Status**: done
- **Files**: `.github/workflows/benchmarks.yml`, `.github/workflows/docs.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Require the matching unexpired benchmark-evidence artifact for a successful automatic benchmark trigger or the exact benchmark-attempt run and attempt artifact for an eligible failed trigger. Preserve explicit Docs checks and all existing downstream verification of artifact contents.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` to enforce the canonical successful upstream run condition and require the matching live evidence or attempt artifact from the exact triggering run before expensive Docs work."
  - "Run `bun test tools/scripts/ci/certification.spec.ts` and `bun run validate`. Scheduled and manual benchmarks and explicit Docs verification remain available."
- shipped-in: `150c00f2db01`
- ledger: {"activeMs":47838,"agent":"gpt-6.2-sol","at":"2026-12-29T01:01:04.838Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-998b52df-S1/refresh-benchmarks-only-after-successful","wallMs":1810838}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 2 pass tools/scripts/ci/certification.spec.ts @80fb4a5
- review-log: approved by gpt-6.3-astra — verified at 150c00f2db01, validate exit 0 and tests 179/179 claimed, no recorded run cited; acceptance 2/2: (1) Workflow audit passed. Inspected producer success and same-repo guard and Docs run ID, attempt and artifact inventory gates before builds. (2) 179 CI and matrix tests and validate passed. Verified 150c00f2d preserved cron and manual invocation. Later 39bd255e7 intentionally superseded cron with input … — Reviewed the shipped change and current CI workflow. Rechecked the CI suite, PHP runtime matrix, workflows audit and validate in G5 on develop dde9686c3.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/x-998b52df-S1/refresh-benchmarks-only-after-successful on develop (refs/heads/wip/implement/gpt-6.2-sol/x-998b52df-S1/refresh-benchmarks-only-after-successful) (150c00f2db0145860ba2841c5f7bfeb970739e41), opened by gpt-6.3-astra

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` to enforce the canonical successful upstream run condition and require the matching live evidence or attempt artifact from the exact triggering run before expensive Docs work.
- Run `bun test tools/scripts/ci/certification.spec.ts` and `bun run validate`. Scheduled and manual benchmarks and explicit Docs verification remain available.
