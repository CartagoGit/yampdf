---
id: x-67b11c43
title: "Certify the npm candidate with its pinned native renderer and cold Sass runtime"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:28:35.500Z
shipped-in:
  - "72ac5d7ceaea"
---

# x-67b11c43 — Certify the npm candidate with its pinned native renderer and cold Sass runtime

## goal

Let the canonical npm publisher stage the exact release SDK while preserving CSS, SCSS and indented Sass proof through an installed consumer.

## why

Exact Yarn/npm publisher run 49330343267 for v0.24.0 at 88b8cdd3 completed all eight worker builds and attached the verified assets, then its registry-candidate stage failed before publication. The offline Docker prepare invoked the newly extended native npm smoke without a verified browser. That smoke also intentionally exercises cold Sass package provisioning, so supplying only a browser to a network-disabled prepare would leave the next dependency unavailable.

## non-goals

- Publishing the failed 0.11.7 candidate by an alternate registry command or moving any existing tag.
- Skipping the installed consumer, verified browser, cold Sass, offline CSS, warm Sass, or receipt integrity checks.
- Adding a second toolbox, registry credentials to staging, or a runtime browser or Sass download on package import.

## slices

- global_gate: none

### S1 — Stage the exact TypeScript candidate using the existing native tooling and verify the receipt offline
- **Status**: done
- **Files**: `.github/workflows/registry-candidate.yml`, `new:tools/scripts/package/prepare-npm-candidate.script.ts`, `releases/components.json`, `docs/distribution.md`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: e2e
- **Decisions**: Share one TypeScript staging entry point for CI and local use. It installs frozen dependencies, uses the verified engine provisioner and runs the existing complete installed-consumer smoke on the already supported Linux x64 glibc native runner. Download permissions are used only for pinned workspace dependencies, verified worker/browser/Sass inputs and the cold Sass proof. The receipt verification remains in the same toolbox with its network disabled. Track the npm-specific staging input in TypeScript release fingerprints, and prepare a certified patch before resuming the official npm path.
- acceptance:
  - "`bun tools/scripts/package/prepare-npm-candidate.script.ts` completes the candidate rehearsal with the verified v0.24.0 assets and exercises the installed ESM/CJS/Bun and CSS, cold/warm SCSS and indented Sass paths. Use an exact source plus matching assets and TEST-only pins."
  - "`bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` succeeds on that receipt in the network-disabled toolbox. `bun run validate` and `bun run typecheck` pass. The subsequent exact hosted candidate must pass before any npm write."
- shipped-in: `72ac5d7ceaea`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-21f33e01
- review-log: requested_changes by mai-code-2-flash — C1 green: exact-source88b8cdd + v0.24.0 worker assets prepared the candidate and network-none Docker registry verify exit0. C2 not green: validate blocked by apps/external-mcp missing package, typecheck passes, and hosted registry-candidate49394047791 fails before build/receipt artifact because prepare-npm-candidate is missing from the exact source clone.; unmet: `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` succeeds on that receipt in the network-disabled toolbox. `bun run validate` and `bun run typecheck` pass. The subsequent exact hosted candidate must pass before any npm write. => The offline TypeScript receipt verification succeeds in network-none Docker (exit0), and candidate72ac5d7ceaea typecheck passes, but validate exits1 because apps/external-mcp/package.json is missing. More decisively, the subsequent hosted run49394047791 (head52043ca7d6011ccfcc373e778cdf4169b2676eff) FAILED in the stage-candidate "Build and verify the exact registry candidate" step: after cloning and checking out exact source88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7, it ran the candidate script as a source-relative module and got "Module not found tools/scripts/package/prepare-npm-candidate.script.ts"; no artifact upload, receipt, or npm write occurred. C1 (exact v0.24.0 preparation and offline receipt) was separately verified, but C2 cannot be approved.

## acceptance

- `bun tools/scripts/package/prepare-npm-candidate.script.ts` completes the candidate rehearsal with the verified v0.24.0 assets and exercises the installed ESM/CJS/Bun and CSS, cold/warm SCSS and indented Sass paths. Use an exact source plus matching assets and TEST-only pins.
- `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` succeeds on that receipt in the network-disabled toolbox. `bun run validate` and `bun run typecheck` pass. The subsequent exact hosted candidate must pass before any npm write.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":147139,"agent":"gpt-6-luna","at":"2026-12-14T16:28:40.698Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-67b11c43-all-G2/verified-npm-native-candidate","wallMs":147139}
