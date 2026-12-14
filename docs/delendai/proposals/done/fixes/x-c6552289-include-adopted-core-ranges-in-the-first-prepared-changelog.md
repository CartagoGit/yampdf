---
id: x-c6552289
title: "Include adopted core ranges in the first prepared changelog"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:36:52.360Z
shipped-in:
  - "1375ce55164f"
---

# x-c6552289 — Include adopted core ranges in the first prepared changelog

## goal

Generate SDK compatibility notes on the first preparation when the planned core version requires changing the supported range.

## why

YamPdf 0.24.0 initial preparation at 71436a437 inferred and wrote the new core range for TypeScript, Python and PHP. Repeating while uncommitted was byte-identical. After the generated manifests were committed, another prepare added three compatibility lines because the dependency fingerprint initially came from committed input HEAD and now sees the generated range. Versions were stable. The release notes should describe the same planned compatibility requirements before and after the preparation commit.

## non-goals

- Suppressing real dependency or range changes.
- Changing release stage, supported range rules, registry permissions, or published artifacts.

## slices

- global_gate: none

### S1 — Use the resolved planned core range when generating compatibility notes
- **Status**: done
- **Files**: `tools/scripts/release/engine/compatibility.service.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the core requirement parser for the component manifest at the released baseline and the prepared manifest on disk. Include a difference in the existing dependency-change note, preserving committed dependency fingerprints, the notes format and historical entries. Use the component baseline selected by the release plan and the baseline registry path when available.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` covers threshold-crossing core adoption, unchanged compatible ranges and byte-stable notes across first prepare, commit and a fresh prepare."
  - "`bun run validate` and `bun run typecheck` pass."
- shipped-in: `1375ce55164f`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 1375ce55164f, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the g73 review worktree at the tree containing delivery 1375ce55164f (ancestor of HEAD): exit 0, 6 pass, 0 fail (69 expect calls). T… (2) Both ran exactly as declared in the same worktree, exit 0: bun run validate ('validate: PASS') and bun run typecheck. — Delivery 1375ce55164f verified: compatibility.service.ts and changelog_files.service.ts now fold the resolved planned core range into the existing dependency-change note (committed dependency fingerprints, notes format and historical entries preserved; component baseline from the release plan with baseline registry path when available). All three gates exited 0 on first attempt. A failure in files the slice did not touch would not be the slice's; none occurred.

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` covers threshold-crossing core adoption, unchanged compatible ranges and byte-stable notes across first prepare, commit and a fresh prepare.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1915299,"agent":"gpt-6-luna","at":"2026-12-14T15:36:57.202Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-c6552289-all-G2/initial-core-adoption-notes","wallMs":13135299}
