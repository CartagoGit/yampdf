---
id: x-fe1c5e71
title: "Wait for exact installed PyPI index visibility before closing a certified publication"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:17:51.198Z
shipped-in:
  - "868952b15fabe4a45e449e221e83ce1916e39699"
---

# x-fe1c5e71 — Wait for exact installed PyPI index visibility before closing a certified publication

## goal

Distinguish accepted uploads, metadata propagation and ordinary pip installation readiness for an exact certified version.

## why

PyPI attempt 2 uploaded both exact 0.17.1 archives and publish attestations before the run failed while observing publication. A later canonical package JSON request confirmed both bytes, but a fresh ordinary pip install still saw only 0.15.0 until the Simple API index caught up.

## non-goals

- No replacement of existing immutable files, no weakening of the existing trusted publisher and no alternative index to qualify an ordinary installation.

## slices

- global_gate: none

### S1 — Wait for reproducible PyPI metadata and ordinary installation index visibility
- **Status**: done
- **Files**: `tools/scripts/package/pypi-publication.script.ts`, `tools/scripts/package/pypi-publication.spec.ts`, `tools/scripts/package/python-consumer-proof.service.ts`, `tools/scripts/release/engine/pypi-metadata.service.ts`, `tools/scripts/release/engine/tests/pypi-metadata.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse the exact PyPI admitted archive identities. Distinguish missing or transient index observations from conflicting archive bytes, with a bounded propagation budget. Require matching Simple API files before fresh ordinary pip proof. Preserve partial-upload recovery and retry without reuploading an already matching archive. Emit bounded phase-specific diagnostics only, without credentials or raw subprocess messages.
- acceptance:
  - "Run `bun test tools/scripts/package/pypi-publication.spec.ts tools/scripts/release/engine/tests/pypi-metadata.spec.ts` with delayed metadata, delayed Simple index, same-version conflict, deadline and idempotent partial retry."
  - "Scenario: on a fresh isolated pip consumer, verify the ordinary public index becomes visible for exact 0.17.1 and render a PDF after its candidate digests and attestations are verified."
- shipped-in: `f0cc57fc66a8`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 868952b15fab, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 2/2: (1) The focused suite passes 16 tests, covering delayed metadata and Simple index, conflicts, deadline, and partial retry behavior. (2) Fresh public PyPI proof waited for exact wheel and sdist index visibility, then cold and warm renders passed one page each. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer20-public.log, peer20-pypi.log and archived release-0.46.0 exact receipts at 41114030dd1

## acceptance

- Run `bun test tools/scripts/package/pypi-publication.spec.ts tools/scripts/release/engine/tests/pypi-metadata.spec.ts` with delayed metadata, delayed Simple index, same-version conflict, deadline and idempotent partial retry.
- Scenario: on a fresh isolated pip consumer, verify the ordinary public index becomes visible for exact 0.17.1 and render a PDF after its candidate digests and attestations are verified.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":270426,"agent":"gpt-6.2-sol","at":"2026-12-28T00:17:59.426Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-fe1c5e71-all/wait-for-pypi-consumer-index-visibility","wallMs":1642000}
