---
id: x-6c1f56e7
title: "Cover encrypted merge rejection and temporary PDF isolation in Preview"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T06:00:40.480Z
shipped-in:
  - "007878c29d9d"
---

# x-6c1f56e7 — Cover encrypted merge rejection and temporary PDF isolation in Preview

## goal

Prove the two unverified HTTP acceptance cases from f-458c2f99 S6 on the Preview merge entrypoint.

## why

The existing merge-session tests only republish with an invalid TMPDIR and check other refusal cases. Exercise a genuine encrypted input and check the same successful route with a dedicated writable temporary directory and the Preview repository cache.

## non-goals

- Keep the merge request contract, encryption policy, production paths, runtime dependencies and prior review state unchanged.

## slices

- global_gate: none

### S1 — Verify encrypted HTTP refusal and no temporary PDF paths
- **Status**: done
- **Files**: `apps/preview/tests/merge-session.spec.ts`, `apps/preview/tests/synthetic-pdf.helper.ts`, `new:apps/preview/tests/fixtures/encrypted-one-page.pdf`
- **Gate**: type
- **Decisions**: Use one small synthetic encrypted PDF fixture generated locally from the existing deterministic page helper, with no runtime encryption dependency. Assert the stable indexed diagnostic and preserved session, digest and bytes. Use an owned writable temp directory and compare PDF paths in the worktree cache, retaining the existing nonexistent TMPDIR proof.
- acceptance:
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` proves encrypted refusal, unchanged previously published data and no observed output PDF paths in the owned temp directory or worktree cache."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `007878c29d9d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 007878c29d9d, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit (worker built locally, engine cache linked): 5 pass, 0 fail, 37 expect() calls, exit 0 (4.05s). The suite imports t… (2) bun run typecheck exit 0; bun run validate PASS exit 0 in this review unit — Independent reviewer (implementer gpt-6.2-sol). The two previously unverified f-458c2f99 S6 HTTP acceptance cases are now proven on the Preview merge entrypoint: a genuine encrypted input is refused with the stable indexed diagnostic while the session/digest/bytes stay untouched, and the successful route runs against a dedicated writable temp directory with PDF-path comparisons against the owned temp dir and worktree cache, retaining the prior nonexistent-TMPDIR proof. The fixture is synthetic and local (no runtime encryption dependency). Non-goals hold: merge contract, encryption policy, production paths and prior review state untouched.

## acceptance

- `bun test apps/preview/tests/merge-session.spec.ts --bail` proves encrypted refusal, unchanged previously published data and no observed output PDF paths in the owned temp directory or worktree cache.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T06:00:45.476Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-6c1f56e7-all-G5/work"}
