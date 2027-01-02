---
id: x-e521c6cd
title: "Verify the installed npm CLI commands on Node 18"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T20:54:59.407Z
---

# x-e521c6cd — Verify the installed npm CLI commands on Node 18

## goal

Restore the Node 18 offline npm certification and verify the installed CLI command and package version.

## why

The current npm package prints setup, version and downloads. The offline release gate only allows the former setup-only help and exits before testing the packaged binding.

## non-goals

- Keep the product command surface and the published package manifest unchanged.

## slices

- global_gate: none

### S1 — Certify the offline npm executable contract
- **Status**: review
- **Files**: `tools/scripts/package/node18-smoke.script.mjs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `node tools/scripts/package/node18-smoke.script.mjs` with Node 18 and pinned Chromium. The installed package metadata must match its CLI version receipt."
- shipped-in: `bad49480f9be`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `node tools/scripts/package/node18-smoke.script.mjs` with Node 18 and pinned Chromium. The installed package metadata must match its CLI version receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T20:55:06.402Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e521c6cd-all-G2/node18-cli-contract"}
