---
id: c-ec56340b
title: "Record the certified YamPdf 0.21.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T23:03:16.252Z
shipped-in:
  - "ed658d1b27e2"
---

# c-ec56340b — Record the certified YamPdf 0.21.0 Git release

## goal

Reconcile the exact protected main promotion and record the published Git tag and component versions on develop.

## why

Promotion PR 47 merged at 5a44e0e3f5a70260ef8788407e2f3581109d8a4d and the release engine published the annotated Git release. The registry bootstrap has its own receipt and is still pending.

## non-goals

- Do not record an npm or other registry publication before it occurs.

## slices

- global_gate: none

### S1 — Reconcile the promoted revision and record the Git release
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/record.script.ts --revision=5a44e0e3f5a70260ef8788407e2f3581109d8a4d --tag=v0.21.0` is idempotent and preserves the published registry map."
  - "`bun run validate` succeeds after recording the exact tag."
- ledger: {"activeMs":305497,"agent":"gpt-6-luna","at":"2026-12-13T23:06:39.497Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-ec56340b-S1/record-v0210-git-release","wallMs":305497}
- shipped-in: `ed658d1b27e2`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- follow-up: c-d0212a84
- review-log: requested_changes by deepseek-v4.1-flash — The recorder command cannot succeed at the current ledger state: it is refused as a downgrade, so the slice needs revalidation against the ledger as it stands.; unmet: `bun tools/scripts/release/engine/record.script.ts --revision=5a44e0e3f5a70260ef8788407e2f3581109d8a4d --tag=v0.21.0` is idempotent and preserves the published registry map. => Ran once at this delivery; exit 1. The script's ancestry guard at tools/scripts/release/engine/record.script.ts:60 ran git merge-base --is-ancestor 5c6526ad932e0bb0ad0beba79cd000773b83c244 5a44e0e3f5a70260ef8788407e2f3581109d8a4d and it returned 1. releases/state.json lastRelease is now v0.21.1 at 5c6526ad, so recording v0.21.0 is a downgrade and is correctly refused; the acceptance cannot pass against the current ledger and must be revalidated. Ledger bytes were unchanged by the attempt.
- review-attribution: gpt-6-luna from commit 344288307a71 names refs/heads/wip/implement/gpt-6-luna/c-ec56340b-S1/record-v0210-git-release (344288307a71ed6016f4f84ead2e42708b130374), opened by deepseek-v4.1-flash

## acceptance

- `bun tools/scripts/release/engine/record.script.ts --revision=5a44e0e3f5a70260ef8788407e2f3581109d8a4d --tag=v0.21.0` is idempotent and preserves the published registry map.
- `bun run validate` succeeds after recording the exact tag.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T23:03:21.495Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-ec56340b-all/work"}
