---
id: c-5efdd965
title: "Record the verified public npm 0.19.0 consumer"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T05:36:16.507Z
shipped-in:
  - "1213e9263fcfb86183e8eaf68a85b414e0c1087c"
---

# c-5efdd965 — Record the verified public npm 0.19.0 consumer

## goal

Record the independently released npm package after verifying protected publication, an ordinary public install, and disconnected rendering.

## why

The exact v0.58.0 promotion at f3a0a02101228b2ad680f090533d1666b640731b authorized npm OIDC run 52453410168. Both prealpha and latest resolve to 0.19.0. The anonymous tarball matches the certified candidate byte for byte and the isolated public default consumer rendered in both bridge and disconnected Docker modes.

## non-goals

- Registry uploads, retagging, lifecycle changes or deployments from this ledger unit.

## slices

- global_gate: none

### S1 — Record exact registry bytes and the public consumer proof
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-public-0.19.0.md`
- **Gate**: none
- **Decisions**: Reuse the canonical protected npm publication recorder and the recorded exact ordinary consumer. Keep every other registry receipt and released version unchanged. The separate native public platform workflow remains evidence of its actual targets and does not replace the required ordinary consumer record.
- acceptance:
  - "Run `bun tools/scripts/package/public-consumer-proof.script.ts npm 0.19.0 f3a0a02101228b2ad680f090533d1666b640731b --output=CHECKPOINT_JSON --live` after the protected publication and retain the cold and disconnected warm render evidence."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.58.0 ts/v0.19.0 52453410168 1 --consumer-proof=CHECKPOINT_JSON` after validating the exact workflow attempt. Reapply it and require unchanged bytes. Run `bun run validate` and preserve all other registry receipts."
- shipped-in: `1213e9263fcf`
- ledger: {"activeMs":64502,"agent":"gpt-6.2-sol","at":"2026-12-29T05:41:07.502Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5efdd965-S1/record-the-verified-public-npm-0-19-0-consumer","wallMs":64502}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 1213e9263fcf, validate exit 0 and tests 33/33 claimed, no recorded run cited; acceptance 2/2: (1) Reviewed retained successful `npm-public-default-consumer.json` after publication: ordinary npm install resolves 0.19.0, exact worker is f3a0a021, cold network… (2) Verified exact run 52453410168 is completed success at f3a0a021 and its publish-npm job succeeded. Ran the exact record-npm command twice with retained consume… — Independently reviewed exact candidate 1213e9263fcfb86183e8eaf68a85b414e0c1087c. Exact protected workflow attempt succeeded; public index matched candidate archive bytes and signatures were valid. Saved public consumer proof has cold and disconnected warm qpdf-verified renders. Two exact recorder replays verified existing receipt with byte-identical ledger; all previous non-npm receipts and historical npm receipt records were preserved. validate and focused record-npm specs passed. No registry writes or workflow dispatches were run.

## acceptance

- Run `bun tools/scripts/package/public-consumer-proof.script.ts npm 0.19.0 f3a0a02101228b2ad680f090533d1666b640731b --output=CHECKPOINT_JSON --live` after the protected publication and retain the cold and disconnected warm render evidence.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.58.0 ts/v0.19.0 52453410168 1 --consumer-proof=CHECKPOINT_JSON` after validating the exact workflow attempt. Reapply it and require unchanged bytes. Run `bun run validate` and preserve all other registry receipts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T05:36:23.006Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5efdd965-all/work"}
