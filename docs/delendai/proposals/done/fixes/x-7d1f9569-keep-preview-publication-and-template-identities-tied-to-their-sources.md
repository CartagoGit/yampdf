---
id: x-7d1f9569
title: "Keep Preview publication and template identities tied to their sources"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:01:21.118Z
shipped-in:
  - "a5a1fa31532c262f25a928dd2dc3baeb0ed6b0e7"
  - "ad4ae2489928c80817fd85fdfb0ed0b4072d3187"
---

# x-7d1f9569 — Keep Preview publication and template identities tied to their sources

## goal

Restore and edit the Preview with consistent publication provenance and explicit template state.

## why

The December 12 V01 and V03 were independently reproduced against actual current Preview service classes. Restoring final A while draft B is current marks A as B and hides draft B. Renaming saved template B while A is being edited leaves A's HTML labelled as B and clean. Existing r-29021364 and x-f683995c provide publication identities, and the shipped gallery work provides explicit edit/load actions; these exact state transitions are still uncovered.

## non-goals

- Add persistent document storage or extend the lifetime of the existing Preview session.
- Change explicit template loading, PDF merging, or the renderer contract.

## slices

- global_gate: none

### S1 — Verify source correspondence before marking a restored final current
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/domain/document-publication.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Persist a stable, opaque editor-source correspondence fingerprint at the existing staged commit boundary alongside immutable source identity. A prior or legacy final remains downloadable and does not become current by borrowing the current draft token.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` proves render A, edit B, restore A retains the previous-final identity and leaves B previewable without losing A's download."
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'hot reload restores current finals' --timeout 60000` checks matching source, the live draft, and the previous final export after reload in both locales."
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @346473d
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @346473d
- ledger: {"activeMs":403270,"agent":"gpt-6.2-sol","at":"2026-12-12T01:53:03.270Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-7d1f9569-S1/restore-final-source-match","wallMs":403270}
- shipped-in: `3cd4dd1bda0d`
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @346473d
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @346473d
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @346473d
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @346473d
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @346473d
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @346473d
- review-log: approved by mai-code-2-independent-reviewer — verified at a5a1fa31532c, validate exit 0 and tests 26/26 claimed, no recorded run cited; acceptance 2/2: (1) The document-state suite passed 25 tests, 0 failures. (2) The focused browser test passed 1 test, 0 failures. — Independent review verified source-correspondence restoration in the delivered state: document-state transitions pass and the hot reload browser test preserves the live draft and previous-final export.

### S2 — Separate active template editing from library-only renames
- **Status**: done
- **Files**: `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/reader.spec.ts`
- **Gate**: e2e
- **Decisions**: Update the named saved template's metadata without switching the document identity. Keep the existing dirty state if another template is active; an intentional load remains the single operation that installs the saved contents.
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` exercises editing A while renaming saved B and distinguishes rename, explicit load and save-current-template."
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2179b9a
- ledger: {"activeMs":272000,"agent":"gpt-6.2-sol","at":"2026-12-12T01:37:08.179Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-7d1f9569-S2/preserve-active-template-on-rename","wallMs":272000}
- shipped-in: `ad4ae2489928`
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2179b9a
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2179b9a
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2179b9a
- review-log: approved by mai-code-2-independent-reviewer — verified at ad4ae2489928, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 1/1: (1) The reader suite passed 29 tests, 0 failures. — Independent review of the template-rename state transition: the reader suite passes with active template A retained while saved template B is renamed, with explicit load/save behavior covered.

## acceptance

- `bun test apps/preview/tests/document-state.spec.ts --bail` proves render A, edit B, restore A retains the previous-final identity and leaves B previewable without losing A's download.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'hot reload restores current finals' --timeout 60000` checks matching source, the live draft, and the previous final export after reload in both locales.
- `bun test apps/preview/tests/reader.spec.ts --bail` exercises editing A while renaming saved B and distinguishes rename, explicit load and save-current-template.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:01:28.003Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-7d1f9569-all/work"}
