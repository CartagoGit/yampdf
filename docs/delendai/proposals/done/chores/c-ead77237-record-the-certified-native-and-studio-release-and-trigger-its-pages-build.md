---
id: c-ead77237
title: "Record the certified native and studio release and trigger its Pages build"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:51:11.315Z
shipped-in:
  - "f98c001565f2e7da494045e736b2bb5bbd8af557"
---

# c-ead77237 — Record the certified native and studio release and trigger its Pages build

## goal

Record actual annotated application tags at the certified main merge for the public Pages build.

## why

The dashboard needs the exact released source and a verified distribution ledger.

## non-goals

- No manual SDK uploads or lifecycle changes.

## slices

- global_gate: none

### S1 — Record the tagged main revision and verify application release notes
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.63.0.md`
- **Gate**: type
- **Decisions**: Read the tagged commit twice through the engine and check retained SDK receipts before enabling Pages.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `f98c001565f2`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at f98c001565f2, validate exit 0 and tests 416/416 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate exited 0; in the exact delivery commit, releases/state.json SHA-256 70a8bdcc6a6978ade9f0e0f8549316ab701ca82bb0dd466aca0cfe1ea2230416 matches b… — The exact tagged main revision is 0aac8f0defc189c66735bdefcd457592c083cad3. No registry receipt was changed by this slice; release evidence records the application tag and changelogs only.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":217251,"agent":"gpt-6.3-astra","at":"2026-12-30T00:51:19.763Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-ead77237-all/record-native-and-studio-release","wallMs":217251}
