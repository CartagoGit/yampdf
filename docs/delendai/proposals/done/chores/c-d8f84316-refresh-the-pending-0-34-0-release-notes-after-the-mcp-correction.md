---
id: c-d8f84316
title: "Refresh the pending 0.34.0 release notes after the MCP correction"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T04:36:52.704Z
shipped-in:
  - "082e891f24e85d10f3dd92f7e3dcb747f00da584"
---

# c-d8f84316 — Refresh the pending 0.34.0 release notes after the MCP correction

## goal

Include the validated MCP archive-setup correction in the single generated release changelog.

## why

The normal prepare after the MCP fix regenerates only the untagged 0.34.0 project changelog and adds its packaging correction. The computed component versions and previous publication evidence stay the same.

## non-goals

- Change version numbers, lifecycle, immutable release history or publish a package.

## slices

- global_gate: none

### S1 — Regenerate and verify the pending project changelog once
- **Status**: done
- **Files**: `CHANGELOG.md`
- **Gate**: type
- **Decisions**: Run the existing release engine with no stage override on the exact reviewed MCP source. Preserve existing published blocks byte for byte, compare a second normal prepare, and verify 0.34.0 remains pre-alpha.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts` twice, confirm the tracked diff contains only the mechanically added MCP release note, and verify the output is byte-identical across repeats."
  - "Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` and `bun run validate` before independent review."
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @1d9ccda
- ledger: {"activeMs":70066,"agent":"gpt-6.2-sol","at":"2026-12-16T04:40:00.066Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-d8f84316-S1/refresh-the-pending-0-34-0-release-notes-after","wallMs":70066}
- shipped-in: `b6abdb1d4fab`
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @1d9ccda
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @1d9ccda
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @1d9ccda
- review-log: approved by gpt-5.6-luna — verified at 082e891f24e8, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Both prepares computed 0.33.0 -> 0.34.0 with identical tracked-status hash; delivery contains exactly the one generated CHANGELOG.md line and preserves existin… (2) Independent project-changelog suite 7 pass/0 fail/81 expectations and validate PASS. — Genuine independent Luna review of exact changelog delivery 082e891f24e85d10f3dd92f7e3dcb747f00da584; no publishing or release state mutation.

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts` twice, confirm the tracked diff contains only the mechanically added MCP release note, and verify the output is byte-identical across repeats.
- Run `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts --bail` and `bun run validate` before independent review.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T04:36:57.882Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-d8f84316-all/work"}
