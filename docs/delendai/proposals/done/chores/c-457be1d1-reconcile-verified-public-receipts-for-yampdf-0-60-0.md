---
id: c-457be1d1
title: "Reconcile verified public receipts for YamPdf 0.60.0"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:08:58.177Z
shipped-in:
  - "ad19a11b9de8"
---

# c-457be1d1 — Reconcile verified public receipts for YamPdf 0.60.0

## goal

Record exact protected publication and installed-consumer receipts for the npm, crates.io, PyPI, and native SDK distributions of YamPdf 0.60.0.

## why

The exact v0.60.0 publication workflows have completed. The release ledger needs the verified receipts, and a concise evidence index should bind them to their hosted runs and proof artifacts.

## non-goals

- Do not start or retry any registry publication workflow.
- Do not deploy Docs or Pages.
- Do not change release tags, component versions, lifecycle stage, or package archives.

## slices

- global_gate: none

### S1 — Record exact protected distribution receipts
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/release-0.60.0-public-distribution-receipts.md`
- **Gate**: type
- **Decisions**: Use only successful protected GitHub Actions run outputs and original attempts. Bind receipts to the exact v0.60.0 main commit and component tags. Keep temporary proof under .cache/yampdf/checkpoints/release-0.60.0 in the primary workspace. Do not retry publishers or make registry writes.
- acceptance:
  - "Run `bun run validate` after recording the exact successful workflow evidence in releases/state.json and verify that prior receipts remain unchanged."
  - "Run `bun run validate` and verify the evidence index identifies the exact main commit, workflow runs, attempts, and artifact digests."
- shipped-in: `ad19a11b9de8`
- ledger: {"activeMs":803671,"agent":"gpt-6-luna","at":"2026-12-29T21:35:02.671Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-457be1d1-S1-G2/reconcile-verified-public-receipts-for-yampdf-0","wallMs":803671}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at ad19a11b9de8, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) bun run validate exited 0 in review unit; record-native-sdk.spec.ts passed 2/2; delivered diff adds only the 0.19.1 native receipt, preserving parent ledger re… (2) bun run validate and bun run typecheck exited 0; index names main eb733bafe8ce, PR 112, four workflow runs and attempts, and artifact digests; local native arc… — Independent review of ad19a11b9de8 and retained release-0.60.0 checkpoint. Exact v0.60.0, core, ts and Python tags peel to eb733bafe8ce; no publication dispatched.

## acceptance

- Run `bun run validate` after recording the exact successful workflow evidence in releases/state.json and verify that prior receipts remain unchanged.
- Run `bun run validate` and verify the evidence index identifies the exact main commit, workflow runs, attempts, and artifact digests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-29T21:09:09.604Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-457be1d1-all-G2/work"}
