---
id: x-fc631845
title: "deploy verified release dashboard to GitHub Pages"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:17:27.991Z
shipped-in:
  - "ae1318543712"
---

# x-fc631845 — deploy verified release dashboard to GitHub Pages

## goal

Build the static YamPdf dashboard from an exact released tag and deploy it through least-privilege GitHub Pages actions.

## why

The existing docs build already supports /yampdf/ but has no Pages deployment and its playground revision follows the workflow SHA rather than the verified release tag.

## non-goals

- No repository settings changes
- No deployment during implementation
- No non-Pages deployment permissions

## slices

- global_gate: none

### S1 — verified Pages release workflow
- **Status**: done
- **Files**: `new:.github/workflows/pages.yml`, `.github/actions/build-docs/action.yml`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` accepts the workflow and policy; the workflow verifies an exact semver project tag reachable from main, builds /yampdf/ with that revision, and grants pages:write/id-token:write only to the deploy job."
- ledger: {"activeMs":475540,"agent":"gpt-5.6-luna","at":"2026-12-14T22:25:30.540Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-fc631845-all/github-pages-dashboard","wallMs":475540}
- shipped-in: `ae1318543712`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ae1318543712, validate exit 0 and tests 177/177 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate ran exactly as declared in the g88 review worktree at the tree containing delivery ae1318543712 (ancestor of HEAD, the 'harden Pages artifact … — Delivery ae1318543712 verified (pages.yml + build-docs action + PROJECT-POLICY.md): the verified Pages release workflow with exact-tag identity, main reachability, artifact identity hardening, and least-privilege permissions. Gate none per the slice; validate is the demanded check and passes. No defects in the delivery.

## acceptance

- `bun run validate` accepts the workflow and policy; the workflow verifies an exact semver project tag reachable from main, builds /yampdf/ with that revision, and grants pages:write/id-token:write only to the deploy job.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T22:17:35.284Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-fc631845-all/github-pages-dashboard"}
