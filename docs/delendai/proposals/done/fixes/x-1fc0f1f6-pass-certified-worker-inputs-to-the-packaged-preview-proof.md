---
id: x-1fc0f1f6
title: "Pass certified worker inputs to the packaged Preview proof"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T23:20:44.507Z
shipped-in:
  - "6de8855b6565"
---

# x-1fc0f1f6 — Pass certified worker inputs to the packaged Preview proof

## goal

Restore the read-only packaged Preview proof for historical and .NET-enabled releases.

## why

The release proof contains an unterminated Bash quote and does not provide verified release worker assets to offline Python candidate preparation. The reusable proof gates npm release publication.

## non-goals

- Change registry publishing permissions or behavior.
- Run a promotion or registry publication.

## slices

- global_gate: none

### S1 — Restore the Preview SDK preparation step and guard its Bash and Docker arguments
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `new:tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the registry candidate workflow's offline, read-only release-worker mount. Parse the actual workflow and syntax-check its Bash blocks. Exercise the real preparation block with isolated stubs to verify the Docker boundary and both capability variants.
- acceptance:
  - "`bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` proves Bash syntax and both release variants, including read-only worker inputs in the network-disabled invocation."
  - "`bun run validate` and `bun run typecheck` pass."
- criterion-evidence: 1 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @90cd151
- ledger: {"activeMs":291803,"agent":"gpt-6.2-sol","at":"2026-12-15T23:27:33.803Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1fc0f1f6-S1/restore-offline-preview-sdk-proof","wallMs":291803}
- shipped-in: `6de8855b6565`
- criterion-evidence: 1 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @90cd151
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @90cd151
- criterion-evidence: 1 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @90cd151
- review-log: approved by gpt-5.6-luna — verified at 6de8855b6565, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Exact workflow spec passed 3/3: Bash syntax plus both .NET-disabled and .NET-enabled preparation variants; network-disabled invocation verifies read-only certi… (2) bun run typecheck and bun run validate both passed; workflow remains limited to certified inputs and no registry or package publication. — Authentic Luna review of canonical P0 merge 7260dcfbe. Live worker mount corroboration was treated as supplemental only. Approval recorded and finish intentionally held pending G144 coordination.

## acceptance

- `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` proves Bash syntax and both release variants, including read-only worker inputs in the network-disabled invocation.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T23:20:50.318Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1fc0f1f6-all/work"}
