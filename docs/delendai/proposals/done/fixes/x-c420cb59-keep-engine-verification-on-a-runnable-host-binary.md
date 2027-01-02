---
id: x-c420cb59
title: "Keep engine verification on a runnable host binary"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T01:18:21.739Z
shipped-in:
  - "6838b32379d2129b4dff829931572cbc04bf79f0"
---

# x-c420cb59 — Keep engine verification on a runnable host binary

## goal

Reject foreign Cargo targets for the local engine verifier and report process launch failures as failed verification.

## why

Independent review of v-9422a354 at 1c4eabfb494e6dc3f1277561a7345884b16c6fff found engine-only publication uses CARGO_BUILD_TARGET's cross-target output and places it at the next native command's canonical executable path. The wrapper reports exit 0 for status, pin and verify when spawn returns a null status. In a disposable two-invocation fixture, a mock Cargo cross build wrote a test binary with an unavailable interpreter. Verify returned 0 with empty stdout and stderr, the incompatible executable remained at the host path, and the next native verification returned the same empty success without a second Cargo build. Normal locked caching and measured warm/cold gains remain useful.

## non-goals

- Do not change ordinary cross-compilation, cache trust or renderer validation policy. Do not remove pre-existing user artifacts automatically.

## slices

- global_gate: none

### S1 — Require a host engine and surface launch or termination failures
- **Status**: done
- **Files**: `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/rust/cargo-cache.service.ts`, `tools/scripts/rust/cargo-cache.spec.ts`, `new:tools/scripts/engine/fetch-engine.spec.ts`
- **Gate**: type
- **Decisions**: Keep the existing fast native path. Only the local engine action rejects an explicit Cargo target that does not match the host toolchain, before building or publishing. Existing canonical engine launch failures and unsuccessful status calls must propagate a deterministic nonzero exit and stderr diagnostic; preserve valid stdout and existing process failure output. Keep the existing normal build and test argument behavior and artifact staging.
- acceptance:
  - "Run `bun test tools/scripts/rust/cargo-cache.spec.ts` with a foreign engine target, an explicitly matching host target, a default host and an ordinary cross-build. Confirm only the host engine can stage the local verifier and a rejected engine cannot change the prior executable."
  - "Run `bun test tools/scripts/engine/fetch-engine.spec.ts` with a disposable CLI fixture covering a rejected foreign build followed by successful default invocation, a pre-existing engine that cannot start, an engine terminated by a signal and an unsuccessful second status call. Check successful verify preserves stdout and any launch/termination failure returns a nonzero exit. Run `bun run typecheck` and `bun run validate`."
- shipped-in: `6838b32379d2`
- ledger: {"activeMs":168918,"agent":"gpt-6.2-sol","at":"2026-12-29T01:25:05.918Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c420cb59-S1/keep-engine-verification-host-safe","wallMs":168918}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/rust/cargo-cache.spec.ts @693ad1f
- criterion-evidence: 2 pass tools/scripts/engine/fetch-engine.spec.ts @693ad1f
- review-log: approved by gpt-6.3-astra — verified at 6838b32379d2, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) Reviewed hostTargetError and fixture assertions rejecting a foreign engine while preserving the previous executable, permitting native default and explicit hos… (2) CLI tests passed for failed launch, SIGTERM, status exit 23 and successful native verify stdout following rejected foreign target. Typecheck and validate passe… — Reviewed implementation and focused test results in g14-focused.log at 0b79d0786. Four pass, 58 assertions. Broader suite has seven pass and unrelated opt-in toolbox skip. See release-0.77.0/g14-tools.log and g14-gate.log.

## acceptance

- Run `bun test tools/scripts/rust/cargo-cache.spec.ts` with a foreign engine target, an explicitly matching host target, a default host and an ordinary cross-build. Confirm only the host engine can stage the local verifier and a rejected engine cannot change the prior executable.
- Run `bun test tools/scripts/engine/fetch-engine.spec.ts` with a disposable CLI fixture covering a rejected foreign build followed by successful default invocation, a pre-existing engine that cannot start, an engine terminated by a signal and an unsuccessful second status call. Check successful verify preserves stdout and any launch/termination failure returns a nonzero exit. Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T01:18:30.252Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c420cb59-all-G36/keep-engine-verification-host-safe"}
