---
id: x-2e6e3edd
title: "x-2643a5ce S1 follow-up: Resolve safe Windows source cache fallback"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-28
follows: x-2643a5ce S1
shipped-in:
  - "cd769a42cdda9fffca285a8710fa542fe78f65c6"
---

# x-2e6e3edd — x-2643a5ce S1 follow-up: Resolve safe Windows source cache fallback

## goal

Meet the criteria gpt-6.2-sol found unmet in x-2643a5ce S1:

- Scenario: hosted native-consumer Windows x64 runs `bun run fetch-engine` from the normal source checkout without an alternate LOCALAPPDATA override, selects the secure per-user cache when legacy ancestry is unsafe, and reaches the existing native ACL refusal test.: The hosted Windows native-consumer run 52233301685 successfully resolved and verified the real per-user engine path, but its Windows job 161525949259 does not run the required native cache ACL refusal test. That test passed in the separate offline-platform job 161583720480. Wire the existing test immediately after browser provisioning in the sandboxed Windows native-consumer job, preserve its one-test execution guard, and verify both steps in the same hosted job.

## why

The review of x-2643a5ce S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-2643a5ce: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Run the shared private engine cache ACL test in the Windows native consumer
- **Status**: done
- **Files**: `new:.github/actions/verify-native-windows-cache/action.yml`, `.github/workflows/native-consumer.yml`, `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Extract the existing Windows Rust test command and one-test assertion into a local composite action. Run it immediately after verified provisioning in Windows native-consumer and retain it on the Windows offline platform. Trigger native-consumer on edits to the cache implementation or action and preserve offline-platform cumulative scope. No Rust runtime or publishing behavior changes.
- acceptance:
  - "Run `bun test tools/scripts/ci/`, `bun tools/scripts/ci/workflows.script.ts`, and `bun run validate`; both jobs must call the same guarded ACL action and action changes must select offline-platform certification."
  - "Verify one exact-SHA Windows native-consumer job on GitHub Actions that provisions from its ordinary checkout under LOCALAPPDATA, executes the exact native ACL refusal test once, and completes the existing consumer checks."
- shipped-in: `cd769a42cdda`
- ledger: {"activeMs":566790,"agent":"gpt-6.2-sol","at":"2026-12-28T08:15:26.790Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-2e6e3edd-S1/x-2643a5ce-s1-follow-up-resolve-safe-windows","wallMs":566790}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at cd769a42cdda, validate exit 0 and tests 179/179 claimed, no recorded run cited; acceptance 2/2: (1) 179 tests passed including action path selection. Workflow audit and validate passed. Both pr.yml:283 and native-consumer.yml:170 call verify-native-windows-ca… (2) At integration c25238c1a Windows x64 native-consumer job 161594883798 succeeded. Its log shows normal checkout, fetch-engine and verify without LOCALAPPDATA ov… — Reviewed the shipped change and current CI workflow. Rechecked the CI suite, PHP runtime matrix, workflows audit and validate in G5 on develop dde9686c3.

## acceptance

- Run `bun test tools/scripts/ci/`, `bun tools/scripts/ci/workflows.script.ts`, and `bun run validate`; both jobs must call the same guarded ACL action and action changes must select offline-platform certification.
- Verify one exact-SHA Windows native-consumer job on GitHub Actions that provisions from its ordinary checkout under LOCALAPPDATA, executes the exact native ACL refusal test once, and completes the existing consumer checks.
