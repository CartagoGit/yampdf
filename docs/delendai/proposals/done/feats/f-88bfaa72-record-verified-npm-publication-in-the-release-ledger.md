---
id: f-88bfaa72
title: "Record verified npm publication in the release ledger"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T02:14:48.517Z
shipped-in:
  - "21ec0a01f4334430e570961e590c6b9acb6e0fd6"
---

# f-88bfaa72 — Record verified npm publication in the release ledger

## goal

Publish truthful npm availability in the existing distribution matrix by mechanically recording the exact public SDK version and certified archive evidence.

## why

The first trusted GitHub publication workflow for yampdf@0.11.4 completed successfully. The public registry serves the version with the same SHA-512 as the certified candidate, and both prealpha and latest resolve to it. The canonical release ledger currently leaves the npm publication map and TypeScript publishedVersion empty. Generated Docs therefore cannot display the confirmed registry state. Public registry metadata appeared before every tarball edge stopped serving the temporary 404, so the recorder must distinguish acknowledged publication from verified availability.

## non-goals

- Publishing or changing registry dist-tags, claiming availability from a workflow exit status alone, introducing a second hand-maintained distribution manifest, or recording a version before an exact verified receipt.

## slices

- global_gate: none

### S1 — Verify publication provenance and record the component version in the existing ledger
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/record-npm.script.ts`, `new:tools/scripts/release/engine/tests/record-npm.spec.ts`, `releases/state.json`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Read the exact certified ZIP receipt and published tarball, reuse existing candidate digest validation, and require the protected npm workflow's completed successful run on the annotated TypeScript tag's main commit. Compare the public package identity, archive SRI and actual downloaded bytes. Record published component/version and attributable artifact and workflow evidence in the existing ledger shape without overriding project Git release or other registry fields. Reject downgrades and mismatched observations. Verify published and default lifecycle tags as separate facts. Leave previously verified state unchanged on transient unavailability. Run the recorder against the 0.11.4 evidence and verify that the generated Docs distribution projection reflects the public registry state. The recorder itself has no registry write or Git push capability.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail` proves exact registry identity and digest, retry idempotence, downgrade refusal, preservation of other component receipts, and no state change on stale or failed responses."
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves both locales consume the existing ledger's registry evidence."
  - "`bun run typecheck` and `bun run validate` exit 0. Record one real case using the successful 0.11.4 workflow and byte-identical public archive."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @9e999ae
- criterion-evidence: 2 pass apps/docs/tests/distribution.spec.ts @9e999ae
- ledger: {"activeMs":692595,"agent":"openai-gpt-6","at":"2026-12-14T02:33:48.595Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/openai-gpt-6/f-88bfaa72-S1/record-verified-npm-publication-in-the-release","wallMs":692595}
- shipped-in: `21ec0a01f433`
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @9e999ae
- criterion-evidence: 2 pass apps/docs/tests/distribution.spec.ts @9e999ae
- review-state: done
- review-implementer: openai-gpt-6
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @9e999ae
- criterion-evidence: 2 pass apps/docs/tests/distribution.spec.ts @9e999ae
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @9e999ae
- criterion-evidence: 2 pass apps/docs/tests/distribution.spec.ts @9e999ae
- review-log: approved by deepseek-v4.1-flash — verified at 21ec0a01f433, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 3/3: (1) Ran once: 6 of 7 cases passed, then the corrupt-archive case hit the suite default 5s timeout at load average 26 with 15 competing builds. Isolated rerun of th… (2) Ran once; 10 passed, 0 failed, 92 assertions. (3) typecheck exit 0 and validate: PASS. releases/state.json publicationReceipts.ts records version 0.11.4 with sha256 cba09374b7f1dec4, SRI integrity, tarball URL… — Approved f-88bfaa72 S1 at 21ec0a01f433: record-npm behavior verified (one case was a load-induced 5s timeout; isolated rerun green), docs ledger consumption 10/10, typecheck/validate green, and the real 0.11.4 npm receipt is recorded with full workflow provenance.

## acceptance

- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail` proves exact registry identity and digest, retry idempotence, downgrade refusal, preservation of other component receipts, and no state change on stale or failed responses.
- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves both locales consume the existing ledger's registry evidence.
- `bun run typecheck` and `bun run validate` exit 0. Record one real case using the successful 0.11.4 workflow and byte-identical public archive.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T02:14:48.902Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-88bfaa72-all-G2/work"}
