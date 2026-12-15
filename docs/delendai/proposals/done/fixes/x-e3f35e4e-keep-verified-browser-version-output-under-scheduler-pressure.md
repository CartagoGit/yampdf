---
id: x-e3f35e4e
title: "Keep verified browser version output under scheduler pressure"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T23:48:16.510Z
shipped-in:
  - "b6072b97ec654f16c6cfc83d653c180a2bcf7cd4"
---

# x-e3f35e4e — Keep verified browser version output under scheduler pressure

## goal

Remove the verifier's successful-output race while preserving bounded output, the launch deadline and cleanup of owned processes.

## why

The full PHP contract run under concurrent cold compilation sometimes rejected the exact checksum-verified Chromium binary with ENGINE_VERSION_MISMATCH and an empty reported version. The serial rerun passed. The verifier has a separate reader thread which can be cancelled after the child exits, before draining already buffered output, without marking the read as failed. Use deterministic synthetic output to exercise the repaired normal and interrupted paths.

## non-goals

- Keep pin, digest and version checks mandatory.
- Leave Windows process ownership to the native Windows qualification slice.

## slices

- global_gate: none

### S1 — Drain bounded verifier output with the child lifetime on Unix
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`
- **Gate**: e2e
- **Decisions**: Use nonblocking reads on Unix in the existing child lifetime loop, with a bounded read per pipe and the same output caps. Drain any buffered bytes after the child exits and reject an incomplete read with an availability diagnostic. Keep scoped tree cleanup and preserve the existing non-Unix path until its native qualification.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib engine_manager_service` proves that a successfully exited child with a pending pipe can still deliver a verified version and bounded overflow is rejected."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec -- --test-threads=1` passes with timeout, corruption and descendant cleanup cases intact."
  - "`bun run validate` passes, and the pinned browser status reports the exact version in a local real-engine smoke."
- ledger: {"activeMs":680682,"agent":"gpt-6.2-sol","at":"2026-12-12T00:06:05.682Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e3f35e4e-S1/drain-verified-output-with-child-lifetime","wallMs":680682}
- shipped-in: `d4f43f3af936`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at b6072b97ec65, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 3/3: (1) PASS at exact SHA b6072b97ec654f16c6cfc83d653c180a2bcf7cd4: command exit 0, 12 passed/0 failed. Log .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/eng… (2) PASS at exact SHA b6072b97ec654f16c6cfc83d653c180a2bcf7cd4: command exit 0, 7 passed/0 failed. Log .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/engi… (3) bun run validate PASS at exact SHA (log .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/engine-exact/x-e3f35e4e-b6072-validate.log); bun run test:engin… — Approve the current exact delivery b6072b97ec654f16c6cfc83d653c180a2bcf7cd4 (first parent 2589896cf7954459ca0046894359e838dff37a65). All declared criteria were rerun at that merge: library tests 12/12, engine_trust_spec 7/7, validate PASS, and pinned local real-engine smoke verified exact 158.0.8127.107; see .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/engine-exact/x-e3f35e4e.json and its b6072 logs. Earlier attempt at d4f43f3a was correctly rejected as stale by DelendAI; no earlier evidence is used for this verdict.
- review-attribution: gpt-6.2-sol from commit b6072b97ec65 names refs/heads/wip/implement/gpt-6.2-sol/x-e3f35e4e-S1/drain-verified-output-with-child-lifetime (b6072b97ec654f16c6cfc83d653c180a2bcf7cd4), opened by gpt-6-luna

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib engine_manager_service` proves that a successfully exited child with a pending pipe can still deliver a verified version and bounded overflow is rejected.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec -- --test-threads=1` passes with timeout, corruption and descendant cleanup cases intact.
- `bun run validate` passes, and the pinned browser status reports the exact version in a local real-engine smoke.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T23:48:21.046Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e3f35e4e-all/keep-proven-browser-version-under-load"}
