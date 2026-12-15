---
id: c-7dd94556
title: "Prepare the YamPdf 0.22.0 pre-alpha release candidate"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:33:37.964Z
shipped-in:
  - "9048b37bceec"
---

# c-7dd94556 — Prepare the YamPdf 0.22.0 pre-alpha release candidate

## goal

Generate the exact project, TypeScript, Preview, and runner release metadata for a guarded pre-alpha promotion.

## why

The verified worker manifest now wins over stale native npm packages. Preview rendering and its real browser suite have an independently reviewed reproducible checkpoint. The release plan on the landed worker fix calls for the next project pre-alpha and patches for TypeScript, Preview, and runner.

## non-goals

- Promoting the lifecycle or publishing to any registry outside the authorized GitHub Actions npm workflow.
- Publishing a tag or package before protected promotion and exact candidate certification.

## slices

- global_gate: none

### S1 — Generate and certify release candidate metadata
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine plan and prepare against the exact integrated head and origin/main. Verify repeat preparation is byte-identical and leaves the existing registry receipts intact. Prepare metadata without bypassing the separate hosted certification and promotion gates.
- acceptance:
  - "`bun run validate` confirms version ledger and compatibility alignment after preparation."
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` verifies the exact-candidate gate."
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release_gates.spec.ts @a65d408
- ledger: {"activeMs":135863,"agent":"gpt-6-luna","at":"2026-12-14T03:38:35.863Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-7dd94556-S1/prepare-0-22-0","wallMs":135863}
- shipped-in: `9048b37bceec`
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release_gates.spec.ts @a65d408
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release_gates.spec.ts @a65d408
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release_gates.spec.ts @a65d408
- review-log: approved by mai-code-2-flash — verified at 9048b37bceec, validate exit 0 and tests 33/33 claimed, no recorded run cited; acceptance 2/2: (1) bun run validate PASS, exit 0 in unit G32 at shipped-in 9048b37bceec; the run explicitly reports "release engine registry, policy and ledger agree (versions ar… (2) ran the exact command: 33 pass / 0 fail, exit 0 (135 expect() calls, 3.19s); the suite exercises the exact-candidate promotion route including "opens the exact… — Candidate 9048b37bceec (plus c42fffcde7fe, c8b531d42fbe) verified ancestor of G29/G32 HEAD. Stale criterion-evidence marker "2 pass @a65d408" predates shipped-in; both acceptance commands were run fresh at shipped-in and passed. Gate type satisfied: validate exit 0, release gates33/33.

## acceptance

- `bun run validate` confirms version ledger and compatibility alignment after preparation.
- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` verifies the exact-candidate gate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:33:46.818Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-7dd94556-all-G2/work"}
