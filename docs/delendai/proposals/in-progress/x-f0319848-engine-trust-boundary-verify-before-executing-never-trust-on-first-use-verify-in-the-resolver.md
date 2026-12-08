---
id: x-f0319848
title: "Engine trust boundary — verify before executing, never trust on first use, verify in the resolver"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T19:48:57.713Z
last-transition-id: aee18e04-2570-46fd-b207-bbdbdfd4aa8e
last-correlation-id: aee18e04-2570-46fd-b207-bbdbdfd4aa8e
last-transition-from: review
last-transition-at: 2026-12-08T14:37:52.402Z
shipped-in:
  - "45b769107ee0ebe862ac6463bf525e031dc03f3d"
  - "fba5d4834b70d11c14818f860ac52e4b029659b4"
  - "b642eb117d655a80a3a6d1444371c4ec48fc2c84"
  - "ae290245c2bb85cf8200cd41829e0c863d03be96"
---

# x-f0319848 — Engine trust boundary — verify before executing, never trust on first use, verify in the resolver

## goal

The engine that the renderer runs must be PROVEN before it runs. Three holes close: (1) the installed engine is EXECUTED (`--version`) before its digest is compared, so a tampered binary already ran; (2) an activation record with no recorded digest is adopted on first use, which proves nothing about the bytes on disk; (3) the resolver that the renderer uses hands over the managed cache binary on EXISTENCE alone, so verifying through the provisioning tool does not protect a later render.

## why

An independent audit of the engine work landed in x-f3e4980a found the verification running in the wrong order. In `verify_installed_at` the binary is executed with `--version` BEFORE `file_digest(bin)` is compared against the recorded digest: a tampered engine has already run by the time the mismatch is noticed. The same audit found that an activation record without a recorded `binarySha256` is adopted (trust on first use), which cannot prove the bytes were ever the verified ones, and that `engine_service::resolve_engine()` — the path `render_service::ensure_engine` uses — returns the managed cache binary when it merely EXISTS, so a render can run an engine that was never verified. It also found the invalid cache is purged BEFORE the provisioning lock is taken, so two processes can race on the purge.

## non-goals

- No registry publication (owner-gated)
- No change to the pinned engine version or its SHA-256
- No contract change (job schema, error codes and the public API stay as they are)
- No new dependency in core/
- No change to the operator overrides YAMPDF_ENGINE / YAMPDF_CHROME, which stay an explicit approval

## slices

- global_gate: lint

### S1 — The engine is verified BEFORE it is executed and an unproven install is never trusted
- **Status**: done
- **Files**: `core/src/engine/engine_manager_service.rs`, `new:core/tests/engine_trust_spec.rs`
- **Gate**: type
- **Decisions**: Verification order is mechanical: the digest is computed and COMPARED first; only a binary whose digest matches the recorded one is executed. An activation record without a recorded binary digest proves nothing about the bytes on disk, so the honest answer is to re-provision from the verified archive (the download path already verifies the archive digest) instead of adopting the bytes as trusted. The revoked-pin list is checked on every use, not only before a download. The invalid cache is purged while the provisioning lock is held, so a concurrent process cannot purge a cache another process is repairing. The engine stays a pinned, digest-verified binary; no new trust anchor is introduced.
- acceptance:
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves a tampered engine is refused with the digest mismatch BEFORE any execution: the test's fake engine writes a marker file when it runs, and the marker does not exist after the refusal"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves an activation record with no recorded binary digest is REFUSED as unproven (never adopted on first use) and the honest answer is to re-provision from the verified archive"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves a revoked pin is refused before the engine is used, not only before a download"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the invalid cache is removed only while the provisioning lock is held, so two concurrent processes cannot both purge it"
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: resubmitted by Himyar — carried for mai-code-2: every commit it brings was made in mai-code-2's unit before Himyar's was entered
- review-log: approved by gpt-6-luna — verified at 45b769107ee0, validate exit 0 and tests 176/176 claimed, no recorded run cited; acceptance 4/4: (1) Fresh reviewer focused run passed 4/4; tampered marker remains absent after SECURITY_POLICY refusal. (2) The no-digest scenario in the fresh 4/4 run returned SECURITY_POLICY, named the missing binary digest, and left the record unchanged. (3) The revocation test executes through the public ensure path with a valid installed digest and receives SECURITY_POLICY before its marker appears. The env hook … (4) Fresh reviewer passed the concurrency test, then repeated it 3/3. It observes both invalid-cache callers, one purge under the lock, one archive request, and on… — Independent review finds no blocking defect. The refusal-only revocation hook cannot un-revoke a configured pin; Command::output waits for the version script, so marker creation is synchronous; the server request counter increments before responding, so joins prove the count; and the concurrency spec passed 3/3 additional repetitions. Focused S1 4/4 and validate passed; full core passed 176/176.
- shipped-in: `45b769107ee0`

### S2 — The renderer verifies the engine it is about to run
- **Status**: done
- **DependsOn**: [S1, S3]
- **Files**: `core/src/engine/engine_service.rs`, `core/tests/engine_trust_spec.rs`
- **Gate**: type
- **Decisions**: The MANAGED CACHE is the path that is verified: `ensure_engine` (the path the renderer uses) verifies the activation record and the binary digest before it hands the binary over. The operator overrides YAMPDF_ENGINE / YAMPDF_CHROME stay an explicit approval and are NOT verified — the operator explicitly chose that binary — and the resolution reports which path was chosen, so the truth is visible instead of implied. The packaged layout and the worktree walk-up are the same managed cache in practice; a packaged engine without an activation record is refused with the honest diagnostic instead of being run unchecked.
- acceptance:
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the managed cache is verified before it is handed to the renderer: a tampered managed engine is refused with the stable diagnostic instead of being rendered with"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the explicit operator overrides YAMPDF_ENGINE and YAMPDF_CHROME keep working (an explicit approval stays an approval) while the managed cache is the path that is verified"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves an unverifiable managed engine produces the stable ENGINE_UNAVAILABLE / SECURITY_POLICY diagnostic and never a silent render with an unchecked binary"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the render parity specs still render with the provisioned engine)"
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: claude-haiku-4.5
- review-log: resubmitted by Saba — carried for mai-code-2: every commit it brings was made in mai-code-2's unit before Saba's was entered
- review-log: approved by claude-haiku-4.5 — verified at fba5d4834b70, validate exit 0 and tests 174/174 claimed, no recorded run cited; acceptance 4/4: (1) Fresh reviewer focused 4/4 passed; the tampered managed-cache marker stays absent and ensure_engine_with_source returns the stable security diagnostic. (2) Fresh test iterates both environment variables, returns the exact approved path, and restores each variable via RAII; managed-cache paths still call digest ver… (3) The no-record/no-digest/tamper scenarios pass with stable codes and no marker, confirming no unchecked binary runs. (4) Implementer full core run passed 174/174; fresh reviewer focused 4/4 and delendai validate exited 0. — Fresh independent review: managed cache remains digest-verified, operator overrides remain explicit, diagnostics stable, and the test safely exercises both YAMPDF_ENGINE and YAMPDF_CHROME with RAII restoration. Focused 4/4 and validate passed; full core passed 174/174.
- shipped-in: `fba5d4834b70`

### S3 — The worker verifies the engine it runs — the public path has no bypass
- **Status**: done
- **DependsOn**: [S1, S4]
- **Files**: `core/src/engine/engine_service.rs`, `core/src/engine/engine_manager_service.rs`, `core/src/render/render_service.rs`, `core/src/render/planner_service.rs`, `core/src/lib.rs`, `core/src/abi/capi_service.rs`, `core/src/transport/worker_service.rs`, `core/tests/worker_engine_trust_spec.rs`, `tools/scripts/rust/native.helper.ts`, `apps/preview/src/server/preview.script.ts`
- **Gate**: type
- **Decisions**: The worker is the PUBLIC entry point of the library: the TypeScript, Python and PHP bindings all reach the engine through it. It resolved the engine with `resolve_engine()` — which returns a PATH without checking the digest — and handed that path to the planner as an OVERRIDE, and the renderer treats an override as an explicit approval. The managed cache therefore reached the renderer UNVERIFIED through the worker, even though the resolver verifies it when it is called directly. The fix is one rule: the worker resolves the engine through the SAME resolver the renderer uses (`ensure_engine_with_source`), and it never presents a managed-cache path as an override. An operator override (YAMPDF_ENGINE / YAMPDF_CHROME) stays an explicit approval and is still passed through. A managed engine that fails verification is REFUSED with the stable diagnostic before any process is spawned.
- acceptance:
  - "`cd core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the worker REFUSES a tampered managed engine: the fake engine writes a marker file when it runs, and the marker does not exist after the refusal, and the diagnostic carries the stable code"
  - "`cd core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` proves the worker still RUNS a verified managed engine (the happy path is not broken by the stricter rule) and that the engine it runs is the one the activation record attests"
  - "`cd core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` proves the operator overrides YAMPDF_ENGINE and YAMPDF_CHROME keep working through the worker (an explicit approval stays an approval)"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at b642eb117d65, validate exit 0 and tests 176/176 claimed, no recorded run cited; acceptance 4/4: (1) Fresh reviewer 4/4 run passed the tampered-marker assertion and SECURITY_POLICY refusal through the public worker path. (2) The verified happy path returned the exact attested binary and EngineSource::VerifiedCache; the focused 4/4 run passed. (3) Fresh tests prove both override variables return EngineSource::OperatorOverride and the exact caller-approved path. (4) Implementer full core passed 176/176; fresh reviewer focused 4/4 and delendai validate also exited 0. — Fresh independent review finds no blockers. Worker path verifies managed engines before wrapping ApprovedEngine, preserves explicit operator overrides, and leaves pure PDF operations independent. Scope paths now point to the current native helper and preview server. Focused 4/4, full core 176/176, and validate passed.
- shipped-in: `45465a0fe588`

### S4 — The status reader never executes the binary it describes
- **Status**: done
- **Files**: `core/src/engine/engine_manager_service.rs`, `new:core/tests/engine_status_spec.rs`
- **Gate**: type
- **Decisions**: `engine_status` is a STATUS reader and must be PASSIVE: it may not execute the binary it describes, because a status call on an untrusted path is exactly the moment an attacker would want code to run. The status is read from the activation record and the bytes on disk only: an installation with a record whose digest matches the binary is `verified`; one with no record is `unproven`; one whose digest does not match is `corrupted`; a revoked pin is `revoked`; an operator-named binary is `operator-approved`. The version is taken from the RECORD, never from running `--version`. The provisioning path (`ensure_engine_managed`) verifies the installed engine before it trusts it, so removing the execution from the status reader removes no protection and adds one: nothing runs before it is proven. The status vocabulary is the honest one the audit names, and it is what the CLI prints.
- acceptance:
  - "`cd core && cargo test --release --test engine_status_spec -- --test-threads=1` exits 0 and the spec proves `engine_status` NEVER executes the binary: a fake engine writes a marker file when it runs, and the marker does not exist after a status call"
  - "`cd core && cargo test --release --test engine_status_spec -- --test-threads=1` proves the status reports the honest state of the installation: an installation with no activation record is reported as unproven, not as verified, and a record whose digest does not match the binary is reported as corrupted"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the provisioning path still verifies the installed engine before it is trusted, so a status call cannot be the step that lets an unverified engine through"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- shipped-in: `45465a0fe588`
- review-state: done
- review-implementer: Celtiberia
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at ae290245c2bb, validate exit 0 and tests 176/176 claimed, no recorded run cited; acceptance 4/4: (1) Fresh reviewer engine_status_spec 2/2 passed; all fake-binary scenarios leave the execution marker absent. (2) Fresh 2/2 run covers Missing, Unverified (no record/no digest), Verified, Corrupted digest/archive mismatch, with distinct machine-readable states and no execu… (3) Fresh reviewer engine_trust_spec 4/4 passed, proving digest-before-execution, unproven/refused handling, revoked refusal, and locked repair independently of st… (4) Full core 176/176 passed in the implementation unit; fresh reviewer status 2/2, trust 4/4, and delendai validate 34/34 all exited 0. — Fresh independent review: engine_status never executes the binary, state mappings are honest and non-vacuous, and provisioning independently re-verifies so status cannot bypass trust. Correct acceptance commands were restored for engine_status_spec vs engine_trust_spec. Focused tests and validate passed.

## acceptance

- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves a tampered engine is refused with the digest mismatch BEFORE any execution: the test's fake engine writes a marker file when it runs, and the marker does not exist after the refusal
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves an activation record with no recorded binary digest is REFUSED as unproven (never adopted on first use) and the honest answer is to re-provision from the verified archive
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves a revoked pin is refused before the engine is used, not only before a download
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the invalid cache is removed only while the provisioning lock is held, so two concurrent processes cannot both purge it
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the managed cache is verified before it is handed to the renderer: a tampered managed engine is refused with the stable diagnostic instead of being rendered with
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the explicit operator overrides YAMPDF_ENGINE and YAMPDF_CHROME keep working (an explicit approval stays an approval) while the managed cache is the path that is verified
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves an unverifiable managed engine produces the stable ENGINE_UNAVAILABLE / SECURITY_POLICY diagnostic and never a silent render with an unchecked binary
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the render parity specs still render with the provisioned engine)
- `cd core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the worker REFUSES a tampered managed engine: the fake engine writes a marker file when it runs, and the marker does not exist after the refusal, and the diagnostic carries the stable code
- `cd core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` proves the worker still RUNS a verified managed engine (the happy path is not broken by the stricter rule) and that the engine it runs is the one the activation record attests
- `cd core && cargo test --release --test worker_engine_trust_spec -- --test-threads=1` proves the operator overrides YAMPDF_ENGINE and YAMPDF_CHROME keep working through the worker (an explicit approval stays an approval)
- `cd core && cargo test --release --test engine_status_spec -- --test-threads=1` exits 0 and the spec proves `engine_status` NEVER executes the binary: a fake engine writes a marker file when it runs, and the marker does not exist after a status call
- `cd core && cargo test --release --test engine_status_spec -- --test-threads=1` proves the status reports the honest state of the installation: an installation with no activation record is reported as unproven, not as verified, and a record whose digest does not match the binary is reported as corrupted
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the provisioning path still verifies the installed engine before it is trusted, so a status call cannot be the step that lets an unverified engine through
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
