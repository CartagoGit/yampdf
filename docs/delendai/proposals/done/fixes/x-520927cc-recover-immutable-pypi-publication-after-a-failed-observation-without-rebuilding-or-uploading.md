---
id: x-520927cc
title: "Recover immutable PyPI publication after a failed observation without rebuilding or uploading"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:06:35.816Z
shipped-in:
  - "549a1d06"
---

# x-520927cc — Recover immutable PyPI publication after a failed observation without rebuilding or uploading

## goal

Record the exact already published Python 0.15.0 source and archives after independent fresh candidate and public installed proofs, preserving normal same-run admission and registry immutability.

## why

Certified publish-pypi run 50689313894 attempt 1 built and qualified exact Python 0.15.0 archives from commit b72554881 and published both; its post-upload observation failed. Anonymous PyPI bytes match the authenticated candidate downloaded and retained before rerun. Attempt 2 correctly refused because the historical rebuild generated different bytes; its rerun also removed the original GitHub artifacts. The exact original wheel and sdist remain locally and publicly available, and cold/disconnected warm public proof passed. Recover evidence without rebuilding or reuploading.

## non-goals

- No registry writes, remote archive replacement, new release tag, version bump, credential exchange, or acceptance of rebuilt artifacts for existing immutable versions.
- Do not weaken the normal successful workflow same-run evidence gate; failed publication recovery must use exact historical workflow certification, actual public bytes, and fresh separately validated candidate/public receipts.

## slices

- global_gate: none

### S1 — Admit explicit read-only failed-publisher recovery and record exact installed public evidence
- **Status**: done
- **DependsOn**: [f-c5b5cdfb, x-8649fb19, c-ecf14563]
- **Files**: `tools/scripts/release/engine/record-pypi.script.ts`, `tools/scripts/release/engine/tests/record-pypi.spec.ts`, `releases/state.json`, `new:docs/delendai/evidence/python-0.15.0-publication.md`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Add an explicit recovery mode to the existing recorder, requiring an exact completed failed main publisher dispatch, successful original candidate and qualify jobs and failed actual publisher step, independently verified original workflow promotion and source certification, exact historical candidate release tag and archive admission, fresh candidate proof and fresh public installed proof from those same exact archive bytes; anonymously compare both public archive hashes and lengths. Keep existing normal successful workflow same-run artifact verification intact. Use existing candidate/proof validation and immutable ledger update. Record recovery disposition, original run/attempt, candidate receipt and private/public proof digests, public archive hashes and exact component source; explain original run artifacts were removed by the rerun and fresh independent private/public qualification recovered the evidence. No upload or authentication paths in recovery. The ordinary no--record invocation is inert for ledger.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-pypi.spec.ts` with failed actual publisher versus failed candidate, missing qualify, wrong workflow source, wrong attempt and immutable receipt tests; existing same-run evidence must still reject mismatches."
  - "Run `bun tools/scripts/package/python-default-proof.script.ts` on the retained exact first candidate and `bun tools/scripts/package/public-consumer-proof.script.ts` against actual PyPI 0.15.0 from that candidate; verify cold disconnected warm, source, worker, browser, hashes, qpdf, A5, text, merged pages and cleanup."
  - "Run the explicit recovery mode of `bun tools/scripts/release/engine/record-pypi.script.ts` read-only then --record inside the official unit for original attempt 1/promotion 75/workflow promotion 78. Verify exact public wheel/sdist bytes, prior ledger receipts unchanged, repeat idempotent and `bun run validate`."
- ledger: {"activeMs":156123,"agent":"gpt-6.2-sol","at":"2026-12-20T23:13:29.123Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-520927cc-S1/recover-immutable-pypi-publication-after-a","wallMs":156123}
- shipped-in: `1655c78757a3`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-pypi.spec.ts @fb27347
- review-log: approved by gpt-5.6-luna — verified at 549a1d06, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) focused record-pypi suite passed 3/3, including failed-publisher recovery and same-run proof checks (2) checkpoint python-public-local-proof.json and python-recovery-private.log document exact retained archives, cold/disconnected warm consumer, source/worker/brow… (3) checkpoint python-recovery-admission.json, python-recovery-record.json, python-recovery-repeat.json and python-recovery-final-repeat.json show read-only then r… — Independent review of canonical merge 549a1d06; no source changes. Focused tests pass and retained checkpoint evidence covers all acceptance criteria.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-pypi.spec.ts` with failed actual publisher versus failed candidate, missing qualify, wrong workflow source, wrong attempt and immutable receipt tests; existing same-run evidence must still reject mismatches.
- Run `bun tools/scripts/package/python-default-proof.script.ts` on the retained exact first candidate and `bun tools/scripts/package/public-consumer-proof.script.ts` against actual PyPI 0.15.0 from that candidate; verify cold disconnected warm, source, worker, browser, hashes, qpdf, A5, text, merged pages and cleanup.
- Run the explicit recovery mode of `bun tools/scripts/release/engine/record-pypi.script.ts` read-only then --record inside the official unit for original attempt 1/promotion 75/workflow promotion 78. Verify exact public wheel/sdist bytes, prior ledger receipts unchanged, repeat idempotent and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T23:06:42.292Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-520927cc-all/work"}
