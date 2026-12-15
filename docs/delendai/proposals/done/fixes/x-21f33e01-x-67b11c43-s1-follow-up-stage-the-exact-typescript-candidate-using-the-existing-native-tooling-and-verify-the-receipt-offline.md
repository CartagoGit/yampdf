---
id: x-21f33e01
title: "x-67b11c43 S1 follow-up: Stage the exact TypeScript candidate using the existing native tooling and verify the receipt offline"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-14
follows: x-67b11c43 S1
shipped-in:
  - "b14516bbcd7f"
---

# x-21f33e01 — x-67b11c43 S1 follow-up: Stage the exact TypeScript candidate using the existing native tooling and verify the receipt offline

## goal

Meet the criteria mai-code-2-flash found unmet in x-67b11c43 S1:

- `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` succeeds on that receipt in the network-disabled toolbox. `bun run validate` and `bun run typecheck` pass. The subsequent exact hosted candidate must pass before any npm write.: The offline TypeScript receipt verification succeeds in network-none Docker (exit0), and candidate72ac5d7ceaea typecheck passes, but validate exits1 because apps/external-mcp/package.json is missing. More decisively, the subsequent hosted run49394047791 (head52043ca7d6011ccfcc373e778cdf4169b2676eff) FAILED in the stage-candidate "Build and verify the exact registry candidate" step: after cloning and checking out exact source88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7, it ran the candidate script as a source-relative module and got "Module not found tools/scripts/package/prepare-npm-candidate.script.ts"; no artifact upload, receipt, or npm write occurred. C1 (exact v0.24.0 preparation and offline receipt) was separately verified, but C2 cannot be approved.

## why

The review of x-67b11c43 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-67b11c43: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Stage the exact TypeScript candidate using the existing native tooling and verify the receipt offline
- **Status**: done
- **Files**: `.github/workflows/registry-candidate.yml`, `new:tools/scripts/package/prepare-npm-candidate.script.ts`, `releases/components.json`, `docs/distribution.md`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` succeeds on that receipt in the network-disabled toolbox. `bun run validate` and `bun run typecheck` pass. The subsequent exact hosted candidate must pass before any npm write. — proven by a spec `delendai work deliver` runs"
- shipped-in: `b14516bbcd7f`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at b14516bbcd7f, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) exact tagged checkout 7a5e9f59fb95918bc6a57b397564cab7f0f961fc passed docker yampdf-toolbox --network none registry-candidate --verify-component=ts; receipt sc… — Independent gpt-5.6-luna review. Reviewer-head source b14516bbcd7f was independently validated with bun run validate and bun run typecheck. The literal verifier was rerun in the exact tagged checkout, not the review HEAD, and passed offline. Retained 0.30 receipts and current 0.31 staged receipt are consistent. Approval is scoped to x-21f33e01; no package publication claim.

## acceptance

- `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` succeeds on that receipt in the network-disabled toolbox. `bun run validate` and `bun run typecheck` pass. The subsequent exact hosted candidate must pass before any npm write.
