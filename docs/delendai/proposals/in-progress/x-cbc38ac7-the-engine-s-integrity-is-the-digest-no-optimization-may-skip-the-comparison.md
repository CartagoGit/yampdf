---
id: x-cbc38ac7
title: "The engine's integrity is the digest — no optimization may skip the comparison"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T10:19:42.894Z
last-transition-id: 76546bfc-92f3-4089-9d84-5c15a217e637
last-correlation-id: 76546bfc-92f3-4089-9d84-5c15a217e637
last-transition-from: ready
last-transition-at: 2026-12-05T10:34:54.507Z
---

# x-cbc38ac7 — The engine's integrity is the digest — no optimization may skip the comparison

## goal

The trust boundary must be the DIGEST, always: no optimization may skip the comparison, and the status must say exactly what is known about the bytes on disk.

## why

An independent audit read the engine trust boundary and found that the optimization added to avoid hashing the 216 MB engine on every call WEAKENS the guarantee it was meant to keep: the activation record also carries the file's size and modification time, and when both match, the digest comparison is SKIPPED. Size and modification time do not prove that the bytes are the same: whoever replaces the binary can restore its modification time, and the comparison that would have caught it never runs. The audit also found that the status reports `verified` whenever the record carries a digest, without comparing the current bytes — so it can certify an engine that has been replaced since it was activated. A security boundary must not be optimized with an assumption weaker than the guarantee it protects.

## non-goals

- No change to the pinned engine version or its SHA-256
- No change to the engine's provisioning, locking or activation
- No new dependency in core/
- No registry publication (owner-gated)

## slices

- global_gate: none

### S1 — The engine's integrity is the digest — no optimization may skip the comparison
- **Status**: pending
- **Files**: `core/src/engine/engine_manager_service.rs`, `core/src/transport/worker_service.rs`, `core/src/pdf/compose_service.rs`, `core/tests/engine_trust_spec.rs`, `core/tests/engine_status_spec.rs`, `core/tests/worker_engine_trust_spec.rs`
- **Gate**: type
- **Decisions**: THE DIGEST IS ALWAYS COMPARED. The shortcut that skipped it — the record carries the file's size and modification time, and an untouched file skips the comparison — is a TOCTOU weakness: whoever replaces the binary can restore its modification time, so the digest would never be compared. It is removed. The cost is the engine's 216 MB and about a second of hashing, paid ONCE per worker and only when a job needs the engine, which is the cost of the guarantee and not a detail to be optimized away. The status stops overstating what it knows: it reports `verified` only when the CURRENT bytes match the recorded digest, `previously-verified` when the record attests a verification that this call did not repeat, `unverified` when there is no digest, and `corrupted` when the bytes do not match. The status never executes the binary. The declared Files name the spec and the source because the file-token resolver truncates a declared path at its `src/` segment, so a declared path naming the source could never resolve.
- acceptance:
  - "`cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the digest is ALWAYS compared: a tampered engine is refused even when its size and modification time are IDENTICAL to the ones the record carries (the file is rewritten in place, so the timestamp is restored), and the binary never runs"
  - "`cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status never overstates what it knows: an installation whose bytes do not match the recorded digest is reported as corrupted, not as verified, and an installation that was verified at activation but whose content has changed since is reported as corrupted rather than as verified"
  - "`cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status NEVER executes the binary (the marker file does not exist after a status call) and that the verification path still refuses an engine whose digest does not match"
  - "`cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"

## acceptance

- `cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the digest is ALWAYS compared: a tampered engine is refused even when its size and modification time are IDENTICAL to the ones the record carries (the file is rewritten in place, so the timestamp is restored), and the binary never runs
- `cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status never overstates what it knows: an installation whose bytes do not match the recorded digest is reported as corrupted, not as verified, and an installation that was verified at activation but whose content has changed since is reported as corrupted rather than as verified
- `cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status NEVER executes the binary (the marker file does not exist after a status call) and that the verification path still refuses an engine whose digest does not match
- `cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
