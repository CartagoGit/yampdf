---
id: f-61e58d62
title: "Reduce the Preview startup payload and defer optional editor modules"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T07:48:55.231Z
shipped-in:
  - "de6832be7434"
---

# f-61e58d62 — Reduce the Preview startup payload and defer optional editor modules

## goal

Transfer and evaluate less JavaScript before the Preview workspace opens, while keeping the existing offline editor and PDF viewer behavior.

## why

On frozen develop dabe858142be, three clean headless sessions at 1440 and 390 pixels each transferred 5,511,233 bytes over 22 requests before the first canvas was observed. The uncompressed app.js alone was 3,971,182 bytes and PDF.js worker was about 1.27 MB. The measured first-canvas upper bounds ranged from 6.37 to 9.14 seconds under concurrent local work; transfer size is reproducible and is measured separately from browser and native rendering latency. The Bun graph identifies Prettier and its plugins and the LESS compiler as heavy synchronous inputs even when no formatting or LESS editing is used. A local build with the same browser target and minification produced a 2,848,067-byte entrypoint; gzip reduced it to 1,375,420 bytes.

## non-goals

- Keep browser rendering and native PDF semantics, source access, and development reload behavior.
- Keep offline packaging and one shared formatter, stylesheet compiler, and PDF.js implementation.
- Do not turn variable wall-clock timing into a cross-platform CI assertion.

## slices

- global_gate: none

### S1 — Build compact browser assets and load optional editor modules on demand
- **Status**: done
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/format.ui.ts`, `apps/preview/src/client/style-compiler.ui.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/hot-reload.spec.ts`
- **Gate**: e2e
- **Decisions**: Use Bun splitting and treat its output manifest as the only authority for hashed chunk URLs. Serve the existing app route and generated assets from memory, preserving the last successful generation if a rebuild fails. Retain the previous successful chunk set during a hot-reload transition and bound retention to the current and previous sets. Minify JS and CSS. Precompute gzip for static assets and negotiate only gzip and identity using RFC 9110 section 12.5.3, with representation-specific strong ETags and Vary. Move the pinned formatter and Less plugins behind async call paths. The canonical empty template starts with known-valid authored source, so initialization and initial diagnostics can skip formatting and parsing that exact source. Preserve validation for edits and stored sources, application race checks, final PDF behavior, localization, and offline use.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` proves RFC 9110 negotiation for absent and empty headers, explicit gzip and identity, zero weights, wildcard precedence, and no acceptable representation. Gzip decodes to the identity bytes. HEAD and 304 are bodyless and preserve the selected representation's validators and Vary. The JS entry remains below 3.2 MB identity and 1.6 MB gzip."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` proves that only canonical generated asset paths are served and an unlisted chunk path returns 404. Generated bundle inputs, transitive Sass inputs, and failure recovery stay covered by the existing build and reload path."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` and `bun test apps/preview/tests/design.spec.ts --bail --timeout 60000` prove a fresh empty workspace reaches first canvas without requesting Prettier or Less chunks. Loading stored content still runs diagnostics; formatting, template application, malformed source messaging, Less preview, and final exports work on first use. Reload tests cover the transition between asset generations."
  - "`bun run typecheck` and `bun run validate` pass. Record the compressed asset totals against the frozen 5,511,233-byte sample, and report first-canvas and native-render timing independently."
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @23e97be
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @23e97be
- criterion-evidence: 3 fail apps/preview/tests/editor.spec.ts @23e97be
- ledger: {"activeMs":875160,"agent":"gpt-6-luna","at":"2026-12-12T08:34:48.160Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-61e58d62-S1/reduce-the-preview-startup-payload-and-defer","wallMs":875160}
- shipped-in: `0603afe4a99d`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @23e97be
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @23e97be
- criterion-evidence: 3 fail apps/preview/tests/editor.spec.ts @23e97be
- review-log: approved by mai-code-2-flash — verified at de6832be7434, validate exit 0 and tests 74/75 claimed, no recorded run cited; acceptance 4/4: (1) Ran the full preview.spec with --bail in the review worktree at its current HEAD, which contains the re-delivery de6832be7434 (the integration merge of the sam… (2) Green inside the same full preview.spec run — the canonical-asset/404-for-unlisted-chunk and build/reload coverage rows are among the 30 passing. (3) editor.spec 38/38, exit 0 (0.5s). design.spec with --timeout 60000: the named row "fresh workspaces reach the canvas before downloading editor tools and load t… (4) bun run typecheck exit 0; bun run validate PASS exit 0. The compressed totals are enforced, not just recorded: the green assertions cap the entry at 3.2 MB ide… — All four criteria verified in the review worktree (worker built, engine linked). The re-delivery de6832be7434 is the integration merge of the same implementing unit and my test tree contains it. The suite run is clean on the second attempt only because the first attempt bailed on an orphan-browser scan polluted by a concurrent design-suite run of the parallel reviewer session in this same worktree path — named here for transparency; the delivery itself is unaffected. Deferred modules (Prettier/Less) confirmed loaded on first use only.
- review-attribution: gpt-6-luna from commit de6832be7434 names refs/heads/wip/implement/gpt-6-luna/f-61e58d62-S1/reduce-the-preview-startup-payload-and-defer (de6832be7434c323fda2b89c612e5adf129a985c), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --bail` proves RFC 9110 negotiation for absent and empty headers, explicit gzip and identity, zero weights, wildcard precedence, and no acceptable representation. Gzip decodes to the identity bytes. HEAD and 304 are bodyless and preserve the selected representation's validators and Vary. The JS entry remains below 3.2 MB identity and 1.6 MB gzip.
- `bun test apps/preview/tests/preview.spec.ts --bail` proves that only canonical generated asset paths are served and an unlisted chunk path returns 404. Generated bundle inputs, transitive Sass inputs, and failure recovery stay covered by the existing build and reload path.
- `bun test apps/preview/tests/editor.spec.ts --bail` and `bun test apps/preview/tests/design.spec.ts --bail --timeout 60000` prove a fresh empty workspace reaches first canvas without requesting Prettier or Less chunks. Loading stored content still runs diagnostics; formatting, template application, malformed source messaging, Less preview, and final exports work on first use. Reload tests cover the transition between asset generations.
- `bun run typecheck` and `bun run validate` pass. Record the compressed asset totals against the frozen 5,511,233-byte sample, and report first-canvas and native-render timing independently.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T07:49:00.927Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-61e58d62-all/work"}
