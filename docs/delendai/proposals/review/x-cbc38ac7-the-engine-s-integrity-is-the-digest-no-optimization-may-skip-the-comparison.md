---
id: x-cbc38ac7
title: "The engine's integrity is the digest — no optimization may skip the comparison"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T10:19:42.894Z
last-transition-id: 6d8709d4-1019-459d-a4ff-0afc047e7fb1
last-correlation-id: 6d8709d4-1019-459d-a4ff-0afc047e7fb1
last-transition-from: in-progress
last-transition-at: 2026-12-05T10:35:02.041Z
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
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the digest is ALWAYS compared: a tampered engine is refused even when its size and modification time are IDENTICAL to the ones the record carries (the file is rewritten in place, so the timestamp is restored), and the binary never runs"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status never overstates what it knows: an installation whose bytes do not match the recorded digest is reported as corrupted, not as verified, and an installation that was verified at activation but whose content has changed since is reported as corrupted rather than as verified"
  - "`cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status NEVER executes the binary (the marker file does not exist after a status call) and that the verification path still refuses an engine whose digest does not match"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":44624,"agent":"qwen-4-max","at":"2026-12-05T10:35:00.624Z","generation":1,"models":[{"model":"claude-haiku-4.5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-cbc38ac7-S1/engine-integrity","wallMs":44624}
- shipped-in: `91eec1aca128`
- review-state: changes_requested
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: requested_changes by gpt-6-luna — Out-of-scope edits in core/src/pdf/compose_service.rs: commit 91eec1a removes the unrelated rotated_bbox helper and rewrites transformed_bounds to replace Vec allocations with an inline fold. Reproduce with git show 91eec1a -- core/src/pdf/compose_service.rs; these changes do not concern engine digest verification or status and are not covered by S1 acceptance. To approve, remove the compose edits from this delivery or submit them separately under an appropriate proposal.

## acceptance

- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` exits 0 and the spec proves the digest is ALWAYS compared: a tampered engine is refused even when its size and modification time are IDENTICAL to the ones the record carries (the file is rewritten in place, so the timestamp is restored), and the binary never runs
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status never overstates what it knows: an installation whose bytes do not match the recorded digest is reported as corrupted, not as verified, and an installation that was verified at activation but whose content has changed since is reported as corrupted rather than as verified
- `cd core && cargo test --release --test engine_trust_spec -- --test-threads=1` proves the status NEVER executes the binary (the marker file does not exist after a status call) and that the verification path still refuses an engine whose digest does not match
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
