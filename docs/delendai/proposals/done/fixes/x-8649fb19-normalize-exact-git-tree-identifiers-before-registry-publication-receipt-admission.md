---
id: x-8649fb19
title: "Normalize exact Git tree identifiers before registry publication receipt admission"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:49:48.268Z
shipped-in:
  - "7280c7b9e"
---

# x-8649fb19 — Normalize exact Git tree identifiers before registry publication receipt admission

## goal

Allow verified historical Rust and Python publication receipts to be recorded when their exact certified promotion trees match, preserving strict SHA and mismatch validation.

## why

Rust bootstrap run 50689327172 attempt 2 completed candidate, publication and actual public consumer successfully. The official record-crates read-only admission failed with 'Main merge tree differs from the exact certified develop candidate tree'. Both Git objects are empirically tree 41011e4ab79d6994058a1dc14649f6b8c0aa9bdc (PR78 head fa130e9e9, merge 11ef7748). The record-crates and record-pypi scripts call assertSameTree with raw git.helper.git stdout which includes a newline; strict SHA regex rejects both. The generic promotion admission trims command output already and Git blob reads intentionally preserve bytes, so normalize only the tree-identifier reader. The public Rust candidate and proof remain immutable under .cache/yampdf/checkpoints/release-0.40.0/crates-bootstrap-50689327172; PyPI uses the same affected recorder pattern.

## non-goals

- No change to strict promotion tree comparison, certification rules, hosted workflow identity, external uploads, credentials, component versions or existing registry ledger receipts. Actual receipt recording is a separate scoped follow-up after real admission passes.

## slices

- global_gate: none

### S1 — Share a normalized tree identity read at the recorder boundary
- **Status**: done
- **Files**: `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/tests/git.helper.spec.ts`, `tools/scripts/release/engine/record-crates.script.ts`, `tools/scripts/release/engine/record-pypi.script.ts`
- **Gate**: type
- **Decisions**: Add one canonical treeRevision(revision, root) reader returning trimmed git rev-parse tree stdout, reuse both protected registry recorders. Keep the low-level git helper returning unmodified output and assertSameTree strictly validating both 40-hex IDs and equality. Regression uses actual temporary Git repository to prove raw newline exists, canonical tree identifier is accepted, same tree across different commits equals, differing content still fails, and raw newline still refused by assertSameTree. Then retry exact real Rust read-only admission without altering state or registry.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/git.helper.spec.ts tools/scripts/release/engine/tests/record-crates.spec.ts tools/scripts/release/engine/tests/record-pypi.spec.ts` with real newline and nonmatching tree regression."
  - "Run `bun run validate` and `git diff --check`; require exact official Rust read-only recorder admission after correction against completed hosted run 50689327172 attempt 2. No external publication or ledger mutation."
- shipped-in: `d8916c524405`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 7280c7b9e, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 2/2: (1) exact focused git-helper, crates-recorder and PyPI-recorder suites pass 9/9, including raw-newline, equal-tree and differing-tree regression (2) registry-record-tree-output-validate.log is PASS, git diff --check is clean, and crates-bootstrap-50689327172/admission.json records read-only run 50689327172 … — Independent review of canonical merge 7280c7b9e; treeRevision trims only rev-parse framing while low-level reads remain unchanged, and both protected recorders reuse it. No source changes.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/git.helper.spec.ts tools/scripts/release/engine/tests/record-crates.spec.ts tools/scripts/release/engine/tests/record-pypi.spec.ts` with real newline and nonmatching tree regression.
- Run `bun run validate` and `git diff --check`; require exact official Rust read-only recorder admission after correction against completed hosted run 50689327172 attempt 2. No external publication or ledger mutation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":94000,"agent":"gpt-6.2-sol","at":"2026-12-20T22:49:56.716Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-8649fb19-all/registry-record-tree-output-fix","wallMs":94000}
